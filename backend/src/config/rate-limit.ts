import { rateLimit } from "express-rate-limit";

import { AppError } from "../errors/app-error.js";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const apiRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,

  limit: 300,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  handler: (_request, _response, next) => {
    next(
      new AppError(
        429,
        "RATE_LIMIT_EXCEEDED",
        "Too many requests. Please try again later.",
      ),
    );
  },
});

export const csrfRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,

  limit: 30,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  handler: (_request, _response, next) => {
    next(
      new AppError(
        429,
        "CSRF_RATE_LIMIT_EXCEEDED",
        "Too many security token requests.",
      ),
    );
  },
});

export const authRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,

  limit: 10,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  handler: (_request, _response, next) => {
    next(
      new AppError(
        429,
        "AUTH_RATE_LIMIT_EXCEEDED",
        "Too many authentication attempts. Please try again later.",
      ),
    );
  },
});