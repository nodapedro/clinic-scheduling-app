import type { RequestHandler } from "express";

import { blockedPeriodService } from "../services/blocked-period.service.js";

import type {
  CreateBlockedPeriodInput,
  UpdateBlockedPeriodInput,
} from "../validators/blocked-period.schema.js";

export const listBlockedPeriods: RequestHandler = async (
  _request,
  response,
) => {
  const blockedPeriods = await blockedPeriodService.listAll();

  response.status(200).json({
    blockedPeriods,
  });
};

export const getBlockedPeriod: RequestHandler = async (_request, response) => {
  const { id } = response.locals.params as {
    id: string;
  };

  const blockedPeriod = await blockedPeriodService.findById(id);

  response.status(200).json({
    blockedPeriod,
  });
};

export const createBlockedPeriod: RequestHandler = async (
  _request,
  response,
) => {
  const input = response.locals.body as CreateBlockedPeriodInput;

  const blockedPeriod = await blockedPeriodService.create(input);

  response.status(201).json({
    blockedPeriod,
  });
};

export const updateBlockedPeriod: RequestHandler = async (
  _request,
  response,
) => {
  const { id } = response.locals.params as {
    id: string;
  };

  const input = response.locals.body as UpdateBlockedPeriodInput;

  const blockedPeriod = await blockedPeriodService.update(id, input);

  response.status(200).json({
    blockedPeriod,
  });
};
