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

function parsePositiveInteger(
  name: string,
  defaultValue: number,
  maxValue = Number.MAX_SAFE_INTEGER,
): number {
  const value = Number(process.env[name] ?? defaultValue);

  if (
    !Number.isInteger(value) ||
    value <= 0 ||
    value > maxValue
  ) {
    throw new Error(
      `${name} must be a valid positive integer.`,
    );
  }

  return value;
}

function parsePort(
  name: string,
  defaultValue: number,
): number {
  return parsePositiveInteger(name, defaultValue, 65535);
}

function parseBoolean(
  name: string,
  defaultValue: boolean,
): boolean {
  const value = process.env[name];

  if (value === undefined) {
    return defaultValue;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  throw new Error(`${name} must be true or false.`);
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

function parseSessionSecret(): string {
  const secret = requiredEnv("SESSION_SECRET");

  if (!/^[a-fA-F0-9]{96}$/.test(secret)) {
    throw new Error(
      "SESSION_SECRET must contain 96 hexadecimal characters.",
    );
  }

  return secret;
}

const nodeEnv = parseNodeEnv();

export const env = {
  nodeEnv,

  isProduction: nodeEnv === "production",

  port: parsePort("PORT", 3000),

  trustProxy: parseBoolean("TRUST_PROXY", false),

  database: {
    host: requiredEnv("DB_HOST"),
    port: parsePort("DB_PORT", 5432),
    username: requiredEnv("DB_USERNAME"),
    password: requiredEnv("DB_PASSWORD"),
    name: requiredEnv("DB_DATABASE"),
  },

  session: {
    name: "clinic.sid",

    secret: parseSessionSecret(),

    idleTimeoutMs:
      parsePositiveInteger(
        "SESSION_IDLE_TIMEOUT_MINUTES",
        30,
        1440,
      ) * 60 * 1000,

    absoluteTimeoutMs:
      parsePositiveInteger(
        "SESSION_ABSOLUTE_TIMEOUT_HOURS",
        12,
        168,
      ) * 60 * 60 * 1000,
  },
} as const;

if (env.session.absoluteTimeoutMs < env.session.idleTimeoutMs) {
  throw new Error(
    "Session absolute timeout must not be shorter than idle timeout.",
  );
}