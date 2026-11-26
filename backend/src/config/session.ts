import session from "express-session";
import connectPgSimple from "connect-pg-simple";

import { env } from "./env.js";

const PostgresSessionStore = connectPgSimple(session);

export const sessionStore = new PostgresSessionStore({
  conObject: {
    host: env.database.host,
    port: env.database.port,
    user: env.database.username,
    password: env.database.password,
    database: env.database.name,

    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  },

  schemaName: "public",
  tableName: "sessions",

  createTableIfMissing: false,

  pruneSessionInterval: 300,

  errorLog: () => {
    console.error("PostgreSQL session store error.");
  },
});

export const sessionMiddleware = session({
  name: env.session.name,

  secret: env.session.secret,

  store: sessionStore,

  resave: false,

  saveUninitialized: false,

  rolling: true,

  cookie: {
    httpOnly: true,

    secure: env.isProduction,

    sameSite: "lax",

    path: "/",

    maxAge: env.session.idleTimeoutMs,
  },
});

export async function closeSessionStore(): Promise<void> {
  await sessionStore.close();
}
