import { Router } from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";

import {
  register,
  login,
  logout,
  getCurrentUser,
} from "../controllers/auth.controller.js";

import {
  authRateLimiter,
} from "../config/rate-limit.js";

import {
  validateRequest,
} from "../middlewares/validate-request.middleware.js";

import {
  registerSchema,
  loginSchema,
} from "../validators/auth.schema.js";

export const authRouter = Router();

authRouter.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");

  next();
});

authRouter.post(
  "/register",
  authRateLimiter,
  validateRequest(registerSchema),
  register,
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateRequest(loginSchema),
  login,
);

authRouter.post(
  "/logout",
  requireAuth,
  logout,
);

authRouter.get(
  "/me",
  requireAuth,
  getCurrentUser,
);