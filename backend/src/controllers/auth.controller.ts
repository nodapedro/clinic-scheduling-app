import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";
import { authService } from "../services/auth.service.js";

import type {
  RegisterInput,
  LoginInput,
} from "../validators/auth.schema.js";

import {
  createAuthenticatedSession,
  destroySession,
  clearSessionCookie,
} from "../utils/session.js";

export const register: RequestHandler = async (
  _request,
  response,
) => {
  const input = response.locals.body as RegisterInput;

  const user = await authService.register(input);

  response.status(201).json({
    user,
  });
};

export const login: RequestHandler = async (
  request,
  response,
) => {
  const input = response.locals.body as LoginInput;

  const user = await authService.authenticate(input);

  const csrfToken = await createAuthenticatedSession(
    request,
    user,
  );

  response.status(200).json({
    user,
    csrfToken,
  });
};

export const logout: RequestHandler = async (
  request,
  response,
) => {
  if (!request.session.user) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Authentication is required.",
    );
  }

  await destroySession(request);

  clearSessionCookie(response);

  response.status(204).end();
};

export const getCurrentUser: RequestHandler = async (
  request,
  response,
) => {
  const userId = request.session.user?.id;

  if (!userId) {
    throw new AppError(
      401,
      "UNAUTHORIZED",
      "Authentication is required.",
    );
  }

  const user =
    await authService.getAuthenticatedUser(userId);

  response.status(200).json({
    user,
  });
};