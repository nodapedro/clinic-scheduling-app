import { AppDataSource } from "../config/data-source.js";

async function checkDatabase(): Promise<void> {
  try {
    await AppDataSource.initialize();

    const result = await AppDataSource.query(`
      SELECT
        current_database() AS database,
        current_user AS username,
        NOW() AS connected_at
    `);

    console.log("Database connection successful!");
    console.log(result[0]);
  } catch (error) {
    console.error("Database connection failed:", error);
    process.exitCode = 1;
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void checkDatabase();