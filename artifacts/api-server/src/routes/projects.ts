import { Router } from "express";
import { db } from "@workspace/db";
import { projects } from "@workspace/db";
import { conversations } from "@workspace/db";
import { eq, desc, count, sql } from "drizzle-orm";
import {
  CreateProjectBody,
  UpdateProjectBody,
  GetProjectParams,
  UpdateProjectParams,
  DeleteProjectParams,
} from "@workspace/api-zod";
import { validate } from "../middlewares/validate";
import { z } from "zod";

const router = Router();

const ListProjectsQuery = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

router.get("/projects/stats", async (req, res, next) => {
  try {
    const [totalProjects] = await db
      .select({ count: count() })
      .from(projects);

    const [totalConversations] = await db
      .select({ count: count() })
      .from(conversations);

    const typeCounts = await db
      .select({ type: projects.type, count: count() })
      .from(projects)
      .groupBy(projects.type);

    const recentActivity = await db
      .select()
      .from(projects)
      .orderBy(desc(projects.updatedAt))
      .limit(5);

    const countByType = (type: string) =>
      typeCounts.find((r) => r.type === type)?.count ?? 0;

    res.json({
      totalProjects: totalProjects.count,
      totalConversations: totalConversations.count,
      designProjects: countByType("design"),
      analysisProjects: countByType("analysis"),
      videoProjects: countByType("video"),
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/projects", validate({ query: ListProjectsQuery }), async (req, res, next) => {
  try {
    const { page, limit } = req.query as any;

    const baseQuery = db.select().from(projects).orderBy(desc(projects.updatedAt));

    if (page !== undefined && limit !== undefined) {
      const offset = (page - 1) * limit;
      const [totalRes] = await db.select({ count: count() }).from(projects);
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

router.post("/projects", validate(CreateProjectBody), async (req, res, next) => {
  try {
    const [project] = await db
      .insert(projects)
      .values({
        name: req.body.name,
        type: req.body.type,
        description: req.body.description,
        thumbnailUrl: req.body.thumbnailUrl,
        conversationId: req.body.conversationId,
      })
      .returning();
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

router.get("/projects/:id", validate({ params: GetProjectParams }), async (req, res, next) => {
  try {
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, req.params.id as any));
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    res.json(project);
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/projects/:id",
  validate({ params: UpdateProjectParams, body: UpdateProjectBody }),
  async (req, res, next) => {
    try {
      const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, req.params.id as any));
      if (!project) {
        res.status(404).json({ error: "Project not found" });
        return;
      }

      const [updated] = await db
        .update(projects)
        .set({
          ...req.body,
          updatedAt: sql`NOW()`,
        })
        .where(eq(projects.id, req.params.id as any))
        .returning();
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/projects/:id", validate({ params: DeleteProjectParams }), async (req, res, next) => {
  try {
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, req.params.id as any));
    if (!project) {
      res.status(404).json({ error: "Project not found" });
      return;
    }
    await db.delete(projects).where(eq(projects.id, req.params.id as any));
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;

