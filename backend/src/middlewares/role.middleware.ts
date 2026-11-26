import type { RequestHandler } from "express";

import type { UserRole } from "../enums/user-role.enum.js";
import type { PublicUser } from "../types/auth.types.js";

import { AppError } from "../errors/app-error.js";

export function requireRole(
  ...allowedRoles: UserRole[]
): RequestHandler {
  return (_request, response, next) => {
    const user = response.locals.user as
      | PublicUser
      | undefined;

    if (!user) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Authentication is required.",
      );
    }

    if (!allowedRoles.includes(user.role)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to access this resource.",
      );
    }

    next();
  };
}