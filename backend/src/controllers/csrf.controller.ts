import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";

export const getCsrfToken: RequestHandler = (
  request,
  response,
  next,
) => {
  if (!request.session.csrfToken) {
    request.session.csrfToken =
      randomBytes(32).toString("hex");
  }

  const csrfToken = request.session.csrfToken;

  request.session.save((error) => {
    if (error) {
      next(error);
      return;
    }

    response.setHeader("Cache-Control", "no-store");

    response.status(200).json({
      csrfToken,
    });
  });
};