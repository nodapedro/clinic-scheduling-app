import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

const SAFE_METHODS = new Set([
  "GET",
  "HEAD",
  "OPTIONS",
]);

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

function tokensMatch(
  providedToken: string,
  expectedToken: string,
): boolean {
  if (
    !TOKEN_PATTERN.test(providedToken) ||
    !TOKEN_PATTERN.test(expectedToken)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(providedToken, "hex"),
    Buffer.from(expectedToken, "hex"),
  );
}

export const csrfMiddleware: RequestHandler = (
  request,
  _response,
  next,
) => {
  if (SAFE_METHODS.has(request.method)) {
    next();
    return;
  }

  const expectedToken = request.session.csrfToken;

  const providedToken =
    request.get("X-CSRF-Token");

  if (
    !expectedToken ||
    !providedToken ||
    !tokensMatch(providedToken, expectedToken)
  ) {
    next(
      new AppError(
        403,
        "INVALID_CSRF_TOKEN",
        "The security token is missing or invalid.",
      ),
    );

    return;
  }

  next();
};