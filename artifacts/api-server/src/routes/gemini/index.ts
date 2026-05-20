import { Router } from "express";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db";
import { eq, desc, count } from "drizzle-orm";
import { ai } from "@workspace/integrations-gemini-ai";
import { generateImage } from "@workspace/integrations-gemini-ai/image";
import {
  CreateGeminiConversationBody,
  SendGeminiMessageBody,
  GenerateGeminiImageBody,
  GetGeminiConversationParams,
  DeleteGeminiConversationParams,
  SendGeminiMessageParams,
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

router.post("/conversations", validate(CreateGeminiConversationBody), async (req, res, next) => {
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

router.get("/conversations/:id", validate({ params: GetGeminiConversationParams }), async (req, res, next) => {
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

router.delete("/conversations/:id", validate({ params: DeleteGeminiConversationParams }), async (req, res, next) => {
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
  validate({ params: SendGeminiMessageParams, body: SendGeminiMessageBody }),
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

      const systemPrompt =
        "You are an expert AI Architectural Operating System called AK P-PRO™, powered by Gemini. You help architects, engineers, designers, and students with building design, facade analysis, material selection, structural systems, BOQ estimation, engineering drawings, and more. Be precise, professional, and insightful.";

      const chatMessages = [
        ...existingMessages.map((m) => ({
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          parts: [{ text: m.content }],
        })),
        { role: "user" as const, parts: [{ text: req.body.content }] },
      ];

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      let fullResponse = "";
      const stream = await ai.models.generateContentStream({
        model: "gemini-3.1-pro-preview",
        contents: chatMessages,
        config: {
          maxOutputTokens: 8192,
          systemInstruction: systemPrompt,
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullResponse += text;
          res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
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
        req.log.error({ err }, "Failed to send gemini message during streaming");
        res.end();
      }
    }
  }
);

router.post("/generate-image", validate(GenerateGeminiImageBody), async (req, res, next) => {
  try {
    const useProModel =
      req.body.model === "nano-banana-pro" || req.body.model === "hi-dream";
    let result: { b64_json: string; mimeType: string };
    if (useProModel) {
      const response = await ai.models.generateContent({
        model: "gemini-3-pro-image-preview",
        contents: [{ role: "user", parts: [{ text: req.body.prompt }] }],
        config: {
          responseModalities: ["IMAGE", "TEXT"],
        },
      });
      const imagePart = response.candidates?.[0]?.content?.parts?.find(
        (p: { inlineData?: { data?: string; mimeType?: string } }) => p.inlineData
      );
      if (!imagePart?.inlineData?.data) throw new Error("No image data in response");
      result = {
        b64_json: imagePart.inlineData.data,
        mimeType: imagePart.inlineData.mimeType ?? "image/png",
      };
    } else {
      result = await generateImage(req.body.prompt);
    }
    res.json({ b64_json: result.b64_json, mimeType: result.mimeType });
  } catch (err) {
    next(err);
  }
});

export default router;
