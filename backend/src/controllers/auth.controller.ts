import type { RequestHandler } from "express";

import { authService } from "../services/auth.service.js";
import type { PublicUser } from "../types/auth.types.js";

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
  await destroySession(request);

  clearSessionCookie(response);

  response.status(204).end();
};

export const getCurrentUser: RequestHandler = (
  _request,
  response,
) => {
  const user = response.locals.user as PublicUser;

  response.status(200).json({
    user,
  });
};