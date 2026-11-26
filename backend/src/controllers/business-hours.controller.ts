import type { RequestHandler } from "express";

import {
  businessHoursService,
} from "../services/business-hours.service.js";

import type {
  CreateBusinessHoursInput,
  UpdateBusinessHoursInput,
} from "../validators/business-hours.schema.js";

export const listBusinessHours: RequestHandler =
  async (_request, response) => {
    const businessHours =
      await businessHoursService.listAll();

    response.status(200).json({
      businessHours,
    });
  };

export const getBusinessHours: RequestHandler =
  async (_request, response) => {
    const { id } = response.locals.params as {
      id: string;
    };

    const businessHours =
      await businessHoursService.findById(id);

    response.status(200).json({
      businessHours,
    });
  };

export const createBusinessHours: RequestHandler =
  async (_request, response) => {
    const input =
      response.locals.body as CreateBusinessHoursInput;

    const businessHours =
      await businessHoursService.create(input);

    response.status(201).json({
      businessHours,
    });
  };

export const updateBusinessHours: RequestHandler =
  async (_request, response) => {
    const { id } = response.locals.params as {
      id: string;
    };

    const input =
      response.locals.body as UpdateBusinessHoursInput;

    const businessHours =
      await businessHoursService.update(id, input);

    response.status(200).json({
      businessHours,
    });
  };