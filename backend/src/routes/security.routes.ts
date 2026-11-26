import { Router } from "express";

import {
  getCsrfToken,
} from "../controllers/csrf.controller.js";

export const securityRouter = Router();

securityRouter.get(
  "/csrf-token",
  getCsrfToken,
);