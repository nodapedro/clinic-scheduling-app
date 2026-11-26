import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";
import { authService } from "../services/auth.service.js";

import {
  destroySession,
  clearSessionCookie,
} from "../utils/session.js";

export const requireAuth: RequestHandler = async (
  request,
  response,
  next,
) => {
  const userId = request.session.user?.id;

  if (!userId) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Authentication is required.",
    );
  }

  try {
    response.locals.user =
      await authService.getAuthenticatedUser(userId);
  } catch (error: unknown) {
    if (
      error instanceof AppError &&
      error.statusCode === 401
    ) {
      await destroySession(request);

      clearSessionCookie(response);
    }

    throw error;
  }

  next();
};