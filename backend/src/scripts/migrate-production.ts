import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";

async function migrate(): Promise<void> {
  if (!env.isProduction) throw new Error("Production migrations require NODE_ENV=production.");
  try {
    await AppDataSource.initialize();
    const migrations = await AppDataSource.runMigrations({ transaction: "all" });
    console.log(`Production migrations applied: ${migrations.length}.`);
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  }
}

migrate().catch((error: unknown) => {
  console.error("Production migration failed:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
