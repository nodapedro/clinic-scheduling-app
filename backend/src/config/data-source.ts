import "reflect-metadata";

import { fileURLToPath } from "node:url";
import { DataSource } from "typeorm";

import { env } from "./env.js";

import { Appointment } from "../entities/appointment.entity.js";
import { BlockedPeriod } from "../entities/blocked-period.entity.js";
import { BusinessHour } from "../entities/business-hour.entity.js";
import { Service } from "../entities/service.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";

const migrationsPath = fileURLToPath(
  new URL("../migrations/", import.meta.url),
).replace(/\\/g, "/");

export const AppDataSource = new DataSource({
  type: "postgres",

  host: env.database.host,
  port: env.database.port,
  username: env.database.username,
  password: env.database.password,
  database: env.database.name,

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

  logging: env.nodeEnv === "development",

  connectTimeoutMS: 5000,
});