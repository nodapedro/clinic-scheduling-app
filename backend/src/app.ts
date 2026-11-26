import express, { type Express } from "express";
import helmet from "helmet";

import { AppDataSource } from "./config/data-source.js";

import {
  notFoundMiddleware,
} from "./middlewares/not-found.middleware.js";

import {
  errorHandlerMiddleware,
} from "./middlewares/error-handler.middleware.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");

  app.use(helmet());

  app.use(express.json({ limit: "20kb" }));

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

  app.use(notFoundMiddleware);

  app.use(errorHandlerMiddleware);

  return app;
}