import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import helmetImport, { type HelmetOptions } from "helmet";
import mongoose from "mongoose";
import { connectDB } from "./configs/db.js";
import { env } from "./configs/env.js";
import { globalErrorHandler } from "./middlewares/globalErrorHandler.js";
import { notFound } from "./middlewares/notFound.js";
import { generalApiLimiter } from "./middlewares/rateLimiter.js";
import { aiRouter } from "./modules/ai/ai.route.js";
import { categoryRouter } from "./modules/categories/category.route.js";
import { dashboardRouter } from "./modules/dashboards/dashboard.route.js";
import { downloadRouter } from "./modules/downloads/download.route.js";
import { orderRouter } from "./modules/orders/order.route.js";
import { stripeWebhookHandler } from "./modules/payments/payment.controller.js";
import { paymentRouter } from "./modules/payments/payment.route.js";
import { productRouter } from "./modules/products/product.route.js";
import { reviewRouter } from "./modules/reviews/review.route.js";
import { sellerApplicationRouter } from "./modules/seller-applications/sellerApplication.route.js";
import { uploadRouter } from "./modules/uploads/upload.route.js";
import { userRouter } from "./modules/users/user.route.js";
import { sendResponse } from "./utils/sendResponse.js";

type HelmetMiddleware = (options?: Readonly<HelmetOptions>) => RequestHandler;
const helmet = helmetImport as unknown as HelmetMiddleware;

const app = express();

app.set("trust proxy", env.TRUST_PROXY);
app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_URL.replace(/\/+$/, ""),
    credentials: true,
  })
);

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

// Stripe webhook MUST use express.raw() BEFORE express.json()
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookHandler
);

app.use(express.json({ limit: env.JSON_BODY_LIMIT }));

app.get("/api/health", (_req: Request, res: Response): void => {
  const dbReady = mongoose.connection.readyState === 1;

  if (!dbReady) {
    res.status(503).json({
      success: false,
      message: "Database not ready",
      code: "DB_UNAVAILABLE",
      details: [],
    });
    return;
  }

  sendResponse(res, {
    message: "PixelMart server healthy",
    data: {
      status: "ok",
      environment: env.NODE_ENV,
    },
  });
});

app.use("/api", generalApiLimiter);

app.use("/api/users", userRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/products", productRouter);
app.use("/api/uploads", uploadRouter);
app.use("/api/seller-applications", sellerApplicationRouter);
app.use("/api/orders", orderRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/downloads", downloadRouter);
app.use("/api/reviews", reviewRouter);
app.use("/api/dashboards", dashboardRouter);
app.use("/api/ai", aiRouter);

app.use(notFound);
app.use(globalErrorHandler);

if (process.env.VERCEL !== "1") {
  app.listen(env.PORT, (): void => {
    console.log(`Server running on http://localhost:${env.PORT}`);
  });
}

export default app;