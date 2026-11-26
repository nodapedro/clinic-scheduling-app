import { Router } from "express";

import {
  listBlockedPeriods,
  getBlockedPeriod,
  createBlockedPeriod,
  updateBlockedPeriod,
} from "../controllers/blocked-period.controller.js";

import { UserRole } from "../enums/user-role.enum.js";

import { requireAuth } from "../middlewares/auth.middleware.js";

import { requireRole } from "../middlewares/role.middleware.js";

import { validateRequest } from "../middlewares/validate-request.middleware.js";

import { idParamsSchema } from "../validators/common.schema.js";

import {
  createBlockedPeriodSchema,
  updateBlockedPeriodSchema,
} from "../validators/blocked-period.schema.js";

export const blockedPeriodRouter = Router();

blockedPeriodRouter.use(requireAuth, requireRole(UserRole.ADMIN));

blockedPeriodRouter.get("/", listBlockedPeriods);

blockedPeriodRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getBlockedPeriod,
);

blockedPeriodRouter.post(
  "/",
  validateRequest(createBlockedPeriodSchema),
  createBlockedPeriod,
);

blockedPeriodRouter.patch(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  validateRequest(updateBlockedPeriodSchema),
  updateBlockedPeriod,
);
