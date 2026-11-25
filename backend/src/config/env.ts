import "dotenv/config";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value || value.trim().length === 0) {
    throw new Error(
      `Missing required environment variable: ${name}`,
    );
  }

  return value;
}

function parsePort(name: string, defaultValue: number): number {
  const value = Number(process.env[name] ?? defaultValue);

  if (!Number.isInteger(value) || value <= 0 || value > 65535) {
    throw new Error(`${name} must be a valid port number.`);
  }

  return value;
}

function parseNodeEnv(): "development" | "test" | "production" {
  const value = process.env.NODE_ENV ?? "development";

  if (
    value !== "development" &&
    value !== "test" &&
    value !== "production"
  ) {
    throw new Error(
      "NODE_ENV must be development, test or production.",
    );
  }

  return value;
}

export const env = {
  nodeEnv: parseNodeEnv(),

  port: parsePort("PORT", 3000),

  database: {
    host: requiredEnv("DB_HOST"),
    port: parsePort("DB_PORT", 5432),
    username: requiredEnv("DB_USERNAME"),
    password: requiredEnv("DB_PASSWORD"),
    name: requiredEnv("DB_DATABASE"),
  },
} as const;