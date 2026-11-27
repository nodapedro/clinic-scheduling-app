import { createServer, type Server } from "node:http";

import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { AppDataSource } from "./config/data-source.js";
import { closeSessionStore } from "./config/session.js";

let server: Server | undefined;
let isShuttingDown = false;

async function closeHttpServer(): Promise<void> {
  if (!server || !server.listening) {
    return;
  }

  const httpServer = server;

  await new Promise<void>((resolve, reject) => {
    httpServer.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function shutdown(reason: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`Shutdown initiated: ${reason}`);

  const timeout = setTimeout(() => {
    console.error("Shutdown timed out.");

    process.exit(1);
  }, 10000);

  try {
    await closeHttpServer();

    console.log("HTTP server closed.");

    const cleanupResults = await Promise.allSettled([
      closeSessionStore(),

      AppDataSource.isInitialized ? AppDataSource.destroy() : Promise.resolve(),
    ]);

    const failed = cleanupResults.some(
      (result) => result.status === "rejected",
    );

    if (failed) {
      throw new Error("One or more database resources could not be closed.");
    }

    console.log("Session store closed.");
    console.log("Database connection closed.");
    console.log("Shutdown completed.");

    process.exitCode = exitCode;
  } catch (error) {
    console.error("Shutdown failed:", error);

    process.exitCode = 1;

    process.exit(1);
  } finally {
    clearTimeout(timeout);
  }
}

async function bootstrap(): Promise<void> {
  try {
    console.log("Starting application...");

    await AppDataSource.initialize();

    if (env.isProduction && await AppDataSource.showMigrations()) {
      throw new Error("Pending database migrations. Run the production migration command first.");
    }

    await AppDataSource.query('SELECT 1 FROM "sessions" LIMIT 1');

    console.log("Database connection established.");

    const app = createApp();

    server = createServer(app);

    await new Promise<void>((resolve, reject) => {
      server!.once("error", reject);

      server!.listen(env.port, "0.0.0.0", () => {
        server!.removeListener("error", reject);

        resolve();
      });
    });

    server.on("error", (error) => {
      console.error("HTTP server error:", error);

      void shutdown("HTTP server error", 1);
    });

    process.once("SIGINT", () => {
      void shutdown("SIGINT");
    });

    process.once("SIGTERM", () => {
      void shutdown("SIGTERM");
    });

    console.log(`Server running on http://localhost:${env.port}`);

    console.log(`Environment: ${env.nodeEnv}`);
  } catch (error) {
    console.error("Application startup failed:", error);

    await shutdown("Startup failure", 1);
  }
}

void bootstrap();
