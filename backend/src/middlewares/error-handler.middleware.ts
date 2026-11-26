import type { ErrorRequestHandler } from "express";

import { QueryFailedError } from "typeorm";

import { AppError } from "../errors/app-error.js";

interface DatabaseError {
  code?: string;
  constraint?: string;
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof QueryFailedError) {
    const databaseError = error.driverError as DatabaseError;

    if (
      databaseError.code === "23P01" &&
      databaseError.constraint === "EXCL_appointments_no_overlap"
    ) {
      return new AppError(
        409,
        "APPOINTMENT_CONFLICT",
        "The selected time slot is unavailable.",
      );
    }

    if (
      databaseError.code === "23P01" &&
      databaseError.constraint === "EXCL_business_hours_no_overlap"
    ) {
      return new AppError(
        409,
        "BUSINESS_HOURS_CONFLICT",
        "The business hours overlap an existing active period.",
      );
    }

    if (
      databaseError.code === "23505" &&
      databaseError.constraint === "UQ_user_accounts_email"
    ) {
      return new AppError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "An account with this email already exists.",
      );
    }

    if (databaseError.code === "23505") {
      return new AppError(
        409,
        "DUPLICATE_RESOURCE",
        "The resource already exists.",
      );
    }
  }

  if (error instanceof Error && "type" in error) {
    switch (error.type) {
      case "entity.parse.failed":
        return new AppError(
          400,
          "INVALID_JSON",
          "The request body contains invalid JSON.",
        );

      case "entity.too.large":
        return new AppError(
          413,
          "PAYLOAD_TOO_LARGE",
          "The request body exceeds the allowed size.",
        );

      case "encoding.unsupported":
      case "charset.unsupported":
        return new AppError(
          415,
          "UNSUPPORTED_ENCODING",
          "The request encoding is not supported.",
        );

      case "request.aborted":
      case "request.size.invalid":
        return new AppError(
          400,
          "INVALID_REQUEST",
          "The request body could not be processed.",
        );
    }
  }

  return new AppError(
    500,
    "INTERNAL_SERVER_ERROR",
    "An unexpected error occurred.",
  );
}

export const errorHandlerMiddleware: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const appError = normalizeError(error);

  if (appError.statusCode >= 500) {
    console.error("Request processing failed.", {
      method: request.method,
      statusCode: appError.statusCode,
      errorCode: appError.code,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }

  response.status(appError.statusCode).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details !== undefined ? { details: appError.details } : {}),
    },
  });
};
