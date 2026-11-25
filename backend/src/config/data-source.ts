import "reflect-metadata";
import "dotenv/config";

import { fileURLToPath } from "node:url";
import { DataSource } from "typeorm";

import { Appointment } from "../entities/appointment.entity.js";
import { BlockedPeriod } from "../entities/blocked-period.entity.js";
import { BusinessHour } from "../entities/business-hour.entity.js";
import { Service } from "../entities/service.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

const dbPort = Number(process.env.DB_PORT ?? "5432");

if (!Number.isInteger(dbPort) || dbPort <= 0 || dbPort > 65535) {
  throw new Error("DB_PORT must be a valid port number.");
}

const migrationsPath = fileURLToPath(
  new URL("../migrations/", import.meta.url),
).replace(/\\/g, "/");

export const AppDataSource = new DataSource({
  type: "postgres",
  host: requiredEnv("DB_HOST"),
  port: dbPort,
  username: requiredEnv("DB_USERNAME"),
  password: requiredEnv("DB_PASSWORD"),
  database: requiredEnv("DB_DATABASE"),

  entities: [
    UserAccount,
    Service,
    Appointment,
    BusinessHour,
    BlockedPeriod,
  ],

  migrations: [`${migrationsPath}*.{ts,js}`],
  migrationsTableName: "migrations",
  migrationsRun: false,
  migrationsTransactionMode: "all",

  synchronize: false,

  logging: process.env.NODE_ENV === "development",
});