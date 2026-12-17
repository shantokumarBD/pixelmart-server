import express, { type NextFunction, type Request, type Response } from "express";
import mongoose from "mongoose";
import { connectDB } from "./configs/db.js";
import { env } from "./configs/env.js";

const app = express();

app.use(async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await connectDB();
    next();
  } catch {
    res.status(503).json({
      success: false,
      message: "Database connection unavailable",
      code: "DB_UNAVAILABLE",
      details: [],
    });
  }
});

app.get("/api/health", (_req: Request, res: Response): void => {
  const dbReady = mongoose.connection.readyState === 1;

  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    message: dbReady ? "PixelMart server healthy" : "Database not ready",
    data: {
      status: dbReady ? "ok" : "degraded",
      environment: env.NODE_ENV,
    },
  });
});

if (process.env.VERCEL !== "1") {
  app.listen(env.PORT, (): void => {
    console.log(`Server running on http://localhost:${env.PORT}`);
  });
}

export default app;