import type { RequestHandler } from "express";
import { z } from "zod";

import {
  AppError,
  type ValidationErrorDetail,
} from "../errors/app-error.js";

type ValidationTarget = "body" | "params" | "query";

function getValidationErrorCode(issue: z.ZodIssue): string {
  const customCodePattern = /^[A-Z][A-Z0-9_]*$/;

  if (customCodePattern.test(issue.message)) {
    return issue.message;
  }

  switch (issue.code) {
    case "invalid_type":
      return "INVALID_TYPE";

    case "too_small":
      return "VALUE_TOO_SMALL";

    case "too_big":
      return "VALUE_TOO_LARGE";

    case "invalid_format":
      return "INVALID_FORMAT";

    case "invalid_value":
      return "INVALID_VALUE";

    case "unrecognized_keys":
      return "UNRECOGNIZED_FIELDS";

    default:
      return "INVALID_VALUE";
  }
}

export function validateRequest<T extends z.ZodType>(
  schema: T,
  target: ValidationTarget = "body",
): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse(request[target]);

    if (!result.success) {
      const details: ValidationErrorDetail[] =
        result.error.issues.map((issue) => ({
          field:
            issue.path.length > 0
              ? issue.path.map(String).join(".")
              : target,

          code: getValidationErrorCode(issue),
        }));

      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          "Request validation failed.",
          details,
        ),
      );

      return;
    }

    response.locals[target] = result.data;

    next();
  };
}