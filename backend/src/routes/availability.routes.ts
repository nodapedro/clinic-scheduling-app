import { Router } from "express";

import { getAvailability, getAvailableDates } from "../controllers/availability.controller.js";

import { UserRole } from "../enums/user-role.enum.js";

import { requireAuth } from "../middlewares/auth.middleware.js";

import { requireRole } from "../middlewares/role.middleware.js";

import { validateRequest } from "../middlewares/validate-request.middleware.js";

import { availabilityQuerySchema, availabilityDatesQuerySchema } from "../validators/availability.schema.js";

export const availabilityRouter = Router();

availabilityRouter.use(
  requireAuth,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
);

availabilityRouter.get(
  "/",
  validateRequest(availabilityQuerySchema, "query"),
  getAvailability,
);

availabilityRouter.get("/dates", validateRequest(availabilityDatesQuerySchema, "query"), getAvailableDates);
