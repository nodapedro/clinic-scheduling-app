import { z } from "zod";

import {
  emailSchema,
  fullNameSchema,
  phoneSchema,
} from "./common.schema.js";

const passwordInputSchema = z.string({
  error: (issue) =>
    issue.input === undefined
      ? "REQUIRED_FIELD"
      : "INVALID_TYPE",
});

export const registrationPasswordSchema =
  passwordInputSchema
    .min(15, {
      error: "PASSWORD_TOO_SHORT",
    })
    .max(128, {
      error: "PASSWORD_TOO_LONG",
    });

export const loginPasswordSchema =
  passwordInputSchema
    .min(1, {
      error: "REQUIRED_FIELD",
    })
    .max(128, {
      error: "PASSWORD_TOO_LONG",
    });

export const registerSchema = z.strictObject({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  password: registrationPasswordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: loginPasswordSchema,
});

export type RegisterInput = z.infer<
  typeof registerSchema
>;

export type LoginInput = z.infer<
  typeof loginSchema
>;