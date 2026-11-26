import { Router } from "express";

import {
  listBusinessHours,
  getBusinessHours,
  createBusinessHours,
  updateBusinessHours,
} from "../controllers/business-hours.controller.js";

import { UserRole } from "../enums/user-role.enum.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/role.middleware.js";

import {
  validateRequest,
} from "../middlewares/validate-request.middleware.js";

import {
  idParamsSchema,
} from "../validators/common.schema.js";

import {
  createBusinessHoursSchema,
  updateBusinessHoursSchema,
} from "../validators/business-hours.schema.js";

export const businessHoursRouter = Router();

businessHoursRouter.use(
  requireAuth,
  requireRole(UserRole.ADMIN),
);

businessHoursRouter.get(
  "/",
  listBusinessHours,
);

businessHoursRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getBusinessHours,
);

businessHoursRouter.post(
  "/",
  validateRequest(createBusinessHoursSchema),
  createBusinessHours,
);

businessHoursRouter.patch(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  validateRequest(updateBusinessHoursSchema),
  updateBusinessHours,
);