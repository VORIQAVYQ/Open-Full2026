import { Router } from "express";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { eq, desc, count } from "drizzle-orm";
import { openrouter } from "@workspace/integrations-openrouter-ai";
import {
  CreateOpenrouterConversationBody,
  SendOpenrouterMessageBody,
  GetOpenrouterConversationParams,
  DeleteOpenrouterConversationParams,
  SendOpenrouterMessageParams,
} from "@workspace/api-zod";
import { validate } from "../../middlewares/validate";
import { z } from "zod";

const router = Router();

const ListConversationsQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

router.get("/conversations", validate({ query: ListConversationsQuery }), async (req, res, next) => {
  try {
    const { page, limit } = req.query as any;
    const baseQuery = db
      .select()
      .from(conversations)
      .orderBy(desc(conversations.createdAt));

    if (page !== undefined && limit !== undefined) {
      const offset = (page - 1) * limit;
      const [totalRes] = await db.select({ count: count() }).from(conversations);
      const totalItems = totalRes.count;

      res.setHeader("X-Total-Count", totalItems.toString());
      res.setHeader("X-Total-Pages", Math.ceil(totalItems / limit).toString());
      res.setHeader("X-Current-Page", page.toString());
      res.setHeader("X-Limit", limit.toString());

      const result = await baseQuery.limit(limit).offset(offset);
      res.json(result);
    } else {
      const result = await baseQuery;
      res.json(result);
    }
  } catch (err) {
    next(err);
  }
});

router.post("/conversations", validate(CreateOpenrouterConversationBody), async (req, res, next) => {
  try {
    const [conv] = await db
      .insert(conversations)
      .values({ title: req.body.title })
      .returning();
    res.status(201).json(conv);
  } catch (err) {
    next(err);
  }
});

router.get("/conversations/:id", validate({ params: GetOpenrouterConversationParams }), async (req, res, next) => {
  try {
    const id = req.params.id as any;
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(messages.createdAt);
    res.json({ ...conv, messages: msgs });
  } catch (err) {
    next(err);
  }
});

router.delete("/conversations/:id", validate({ params: DeleteOpenrouterConversationParams }), async (req, res, next) => {
  try {
    const id = req.params.id as any;
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));
    if (!conv) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

router.post(
  "/conversations/:id/messages",
  validate({ params: SendOpenrouterMessageParams, body: SendOpenrouterMessageBody }),
  async (req, res, next) => {
    try {
      const id = req.params.id as any;
      const [conv] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, id));
      if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      const existingMessages = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, id))
        .orderBy(messages.createdAt);

      await db.insert(messages).values({
        conversationId: id,
        role: "user",
        content: req.body.content,
      });

      const chatMessages = [
        {
          role: "system" as const,
          content:
            "You are an expert AI Architectural Operating System called AK P-PRO™, powered by DeepSeek. You help architects, engineers, designers, and students with building design, facade analysis, material selection, structural systems, BOQ estimation, engineering drawings, and more. Be precise, professional, and insightful.",
        },
        ...existingMessages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user" as const, content: req.body.content },
      ];

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      let fullResponse = "";
      const stream = await openrouter.chat.completions.create({
        model: "deepseek/deepseek-v4-pro",
        max_tokens: 8192,
        messages: chatMessages,
        stream: true,
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      await db.insert(messages).values({
        conversationId: id,
        role: "assistant",
        content: fullResponse,
      });
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      if (!res.headersSent) {
        next(err);
      } else {
        req.log.error({ err }, "Failed to send openrouter message during streaming");
        res.end();
      }
    }
  }
);

export default router;
