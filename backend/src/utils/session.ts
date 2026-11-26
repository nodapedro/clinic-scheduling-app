import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";

import { env } from "../config/env.js";
import type { PublicUser } from "../types/auth.types.js";

export function regenerateSession(
  request: Request,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

export function saveSession(
  request: Request,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    request.session.save((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

export function destroySession(
  request: Request,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    request.session.destroy((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

export function clearSessionCookie(
  response: Response,
): void {
  response.clearCookie(env.session.name, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "lax",
    path: "/",
  });
}

export async function createAuthenticatedSession(
  request: Request,
  user: PublicUser,
): Promise<string> {
  await regenerateSession(request);

  request.session.user = {
    id: user.id,
    role: user.role,
  };

  request.session.authenticatedAt = Date.now();

  request.session.csrfToken =
    randomBytes(32).toString("hex");

  await saveSession(request);

  return request.session.csrfToken;
}