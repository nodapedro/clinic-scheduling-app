import express, { type Express } from "express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { AppDataSource } from "./config/data-source.js";
import { env } from "./config/env.js";
import { sessionMiddleware } from "./config/session.js";

import { apiRateLimiter, csrfRateLimiter } from "./config/rate-limit.js";

import { sessionExpirationMiddleware } from "./middlewares/session-expiration.middleware.js";

import { csrfMiddleware } from "./middlewares/csrf.middleware.js";

import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";

import { errorHandlerMiddleware } from "./middlewares/error-handler.middleware.js";

import { securityRouter } from "./routes/security.routes.js";

import { authRouter } from "./routes/auth.routes.js";

import {
  publicServiceRouter,
  adminServiceRouter,
} from "./routes/service.routes.js";

import { businessHoursRouter } from "./routes/business-hours.routes.js";

import { blockedPeriodRouter } from "./routes/blocked-period.routes.js";

import { availabilityRouter } from "./routes/availability.routes.js";

import {
  appointmentRouter,
  adminAppointmentRouter,
} from "./routes/appointment.routes.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");

  if (env.trustProxy) {
    app.set("trust proxy", 1);
  }

  app.use(helmet());

  // Dynamic API data (including errors) must not be reused from a cache.
  app.use("/api", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });

  app.get("/api/health", (_request, response) => {
    response.status(200).json({
      status: "ok",
      service: "clinic-scheduling-backend",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/ready", async (_request, response) => {
    try {
      if (!AppDataSource.isInitialized) {
        throw new Error("DataSource is not initialized.");
      }

      await AppDataSource.query("SELECT 1");

      await AppDataSource.query('SELECT 1 FROM "sessions" LIMIT 1');

      response.status(200).json({
        status: "ready",
        database: "connected",
        timestamp: new Date().toISOString(),
      });
    } catch {
      response.status(503).json({
        status: "unavailable",
        database: "unavailable",
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use("/api", apiRateLimiter);

  app.use("/api/security", csrfRateLimiter);

  app.use(express.json({ limit: "20kb" }));

  app.use("/api", sessionMiddleware);

  app.use("/api", sessionExpirationMiddleware);

  app.use("/api", csrfMiddleware);

  app.use("/api/security", securityRouter);

  app.use("/api/auth", authRouter);

  app.use("/api/services", publicServiceRouter);

  app.use("/api/admin/services", adminServiceRouter);

  app.use("/api/admin/business-hours", businessHoursRouter);

  app.use("/api/admin/blocked-periods", blockedPeriodRouter);

  app.use("/api/availability", availabilityRouter);

  app.use("/api/appointments", appointmentRouter);

  app.use("/api/admin/appointments", adminAppointmentRouter);

  // Never serve the SPA for an unknown API route.
  app.use("/api", notFoundMiddleware);

  if (env.isProduction) {
    const browserDirectory = fileURLToPath(
      new URL("../../frontend/dist/frontend/browser/", import.meta.url),
    );
    const indexFile = join(browserDirectory, "index.html");
    if (!existsSync(indexFile)) {
      throw new Error("Production Angular build not found. Build the frontend first.");
    }

    app.use(express.static(browserDirectory, {
      index: false,
      redirect: false,
      maxAge: "1h",
      setHeaders: (response, filePath) => {
        if (extname(filePath) === ".html") response.setHeader("Cache-Control", "no-store");
      },
    }));

    // Deep links are handled by the Angular router. Missing assets still return 404.
    app.get("/{*path}", (request, response, next) => {
      if (extname(request.path) || !request.accepts("html")) {
        next();
        return;
      }
      response.setHeader("Cache-Control", "no-store");
      response.sendFile(indexFile);
    });
  }

  app.use(notFoundMiddleware);

  app.use(errorHandlerMiddleware);

  return app;
}
