import "dotenv/config";
import { spawnSync } from "node:child_process";

const developmentDatabase = "clinic_schedulling_app";
const testDatabase = "clinic_schedulling_app_test";

const suites = {
  "validation:check": "check-validation.ts",
  "security:check": "check-security.ts",
  "auth:foundation:check": "check-auth-foundation.ts",
  "auth:service:check": "check-auth-service.ts",
  "auth:integration:check": "check-auth-integration.ts",
  "admin:check": "check-admin.ts",
  "services:check": "check-services.ts",
  "business-hours:check": "check-business-hours.ts",
  "blocked-periods:check": "check-blocked-periods.ts",
  "availability:check": "check-availability.ts",
} as const;

function execute(args: string[]): void {
  const result = spawnSync(process.execPath, ["--import", "tsx", ...args], {
    env: process.env,
    stdio: "inherit",
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Child process failed (${result.status ?? result.signal}).`);
  }
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Tests cannot run in production.");
  }
  const command = process.argv[2] ?? "all";
  if (command !== "all" && command !== "migrate" && command !== "status" && !Object.hasOwn(suites, command)) {
    throw new Error(`Unknown test command: ${command}`);
  }

  // Identify the existing database-name variable without copying credentials.
  // An explicit variable name can be supplied if the configuration uses a
  // different naming convention. The resolved env is checked before any SQL.
  const explicitKey = process.env.TEST_DATABASE_ENV_KEY;
  const keys = explicitKey ? [explicitKey] : Object.keys(process.env).filter(
    (key) => /^(DB|DATABASE|POSTGRES)_(NAME|DATABASE|DB)$/.test(key)
      && [developmentDatabase, testDatabase].includes(process.env[key] ?? ""),
  );
  if (keys.length === 0 || keys.some((key) => ![developmentDatabase, testDatabase].includes(process.env[key] ?? ""))) {
    throw new Error("Cannot identify the database-name variable. Set TEST_DATABASE_ENV_KEY to the variable used by config/env.ts.");
  }
  for (const key of keys) process.env[key] = testDatabase;

  // Load the application's config only AFTER selecting the test database.
  const { env } = await import("../config/env.js");
  if (env.isProduction || env.database.name !== testDatabase || !["localhost", "127.0.0.1", "::1"].includes(env.database.host)) {
    throw new Error("Refusing to run outside the dedicated local test database.");
  }
  console.log(`Test database: ${env.database.name}`);

  if (command === "migrate" || command === "status") {
    execute([
      "./node_modules/typeorm/cli.js",
      command === "migrate" ? "migration:run" : "migration:show",
      "-d", "./src/config/data-source.ts",
    ]);
    return;
  }

  // Do not run tests against an outdated test schema.
  const { AppDataSource } = await import("../config/data-source.js");
  try {
    await AppDataSource.initialize();
    const rows = await AppDataSource.query("SELECT current_database() AS name");
    if (rows[0]?.name !== testDatabase) throw new Error("Unexpected connected database.");
    if (await AppDataSource.showMigrations()) {
      throw new Error("Pending test migrations. Run npm run test:db:migrate.");
    }
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  }

  const selected = command === "all" ? Object.entries(suites) : [[command, suites[command as keyof typeof suites]]];
  for (const [name, file] of selected) {
    console.log(`\n> ${name}`);
    execute([`src/scripts/${file}`]);
  }
  console.log("\nAll selected test suites passed.");
}

main().catch((error: unknown) => {
  // Avoid printing connection configuration or query parameters.
  console.error("Test runner failed:", error instanceof Error ? error.name : "Unknown error");
  if (error instanceof Error && error.name === "Error") console.error(error.message);
  process.exitCode = 1;
});
