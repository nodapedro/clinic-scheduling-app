import type { RequestHandler } from "express";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";

export const sessionExpirationMiddleware: RequestHandler = (
  request,
  response,
  next,
) => {
  const authenticatedAt =
    request.session.authenticatedAt;

  if (!request.session.user) {
    next();
    return;
  }

  const now = Date.now();

  const isExpired =
    typeof authenticatedAt !== "number" ||
    !Number.isFinite(authenticatedAt) ||
    authenticatedAt > now ||
    now - authenticatedAt >=
      env.session.absoluteTimeoutMs;

  if (!isExpired) {
    next();
    return;
  }

  request.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }

    response.clearCookie(env.session.name, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: "lax",
      path: "/",
    });

    next(
      new AppError(
        401,
        "SESSION_EXPIRED",
        "Your session has expired. Please sign in again.",
      ),
    );
  });
};