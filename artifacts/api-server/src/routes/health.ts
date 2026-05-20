import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/healthz", async (req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({
      status: "ok",
      database: "connected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    if (req.log) {
      req.log.error({ err }, "Health check failed");
    } else {
      console.error("Health check failed:", err);
    }
    res.status(503).json({
      status: "error",
      database: "disconnected",
      error: err.message || String(err),
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  }
});


export default router;
