import type { RequestHandler } from "express";

import { availabilityService } from "../services/availability.service.js";

import type { AvailabilityQuery, AvailabilityDatesQuery } from "../validators/availability.schema.js";

export const getAvailability: RequestHandler = async (_request, response) => {
  const input = response.locals.query as AvailabilityQuery;

  const availability = await availabilityService.getAvailability(input);

  response.setHeader("Cache-Control", "no-store");

  response.status(200).json(availability);
};

export const getAvailableDates: RequestHandler = async (_request, response) => {
  const result = await availabilityService.getAvailableDates(response.locals.query as AvailabilityDatesQuery);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};
