import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

import {
  destroySession,
  clearSessionCookie,
} from "../utils/session.js";

export const sessionExpirationMiddleware: RequestHandler =
  async (request, response, next) => {
    if (!request.session.user) {
      next();
      return;
    }

    const authenticatedAt =
      request.session.authenticatedAt;

    const now = Date.now();

    const isInvalid =
      typeof authenticatedAt !== "number" ||
      !Number.isFinite(authenticatedAt) ||
      authenticatedAt > now;

    const isExpired =
      typeof authenticatedAt === "number" &&
      now - authenticatedAt >=
        env.session.absoluteTimeoutMs;

    if (isInvalid || isExpired) {
      await destroySession(request);

      clearSessionCookie(response);

      throw new AppError(
        401,
        "SESSION_EXPIRED",
        "Your session has expired. Please sign in again.",
      );
    }

    next();
  };