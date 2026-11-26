import { Router } from "express";

import {
  listPublicServices,
  getPublicService,
  listAdminServices,
  getAdminService,
  createService,
  updateService,
} from "../controllers/service.controller.js";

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
  createServiceSchema,
  updateServiceSchema,
} from "../validators/service.schema.js";

export const publicServiceRouter = Router();

publicServiceRouter.get(
  "/",
  listPublicServices,
);

publicServiceRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getPublicService,
);

export const adminServiceRouter = Router();

adminServiceRouter.use(
  requireAuth,
  requireRole(UserRole.ADMIN),
);

adminServiceRouter.get(
  "/",
  listAdminServices,
);

adminServiceRouter.get(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  getAdminService,
);

adminServiceRouter.post(
  "/",
  validateRequest(createServiceSchema),
  createService,
);

adminServiceRouter.patch(
  "/:id",
  validateRequest(idParamsSchema, "params"),
  validateRequest(updateServiceSchema),
  updateService,
);