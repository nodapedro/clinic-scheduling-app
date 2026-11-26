import type { RequestHandler } from "express";

import {
  serviceManagementService,
} from "../services/service.service.js";

import type {
  CreateServiceInput,
  UpdateServiceInput,
} from "../validators/service.schema.js";

export const listPublicServices: RequestHandler = async (
  _request,
  response,
) => {
  const services =
    await serviceManagementService.listActive();

  response.status(200).json({
    services,
  });
};

export const getPublicService: RequestHandler = async (
  _request,
  response,
) => {
  const { id } = response.locals.params as {
    id: string;
  };

  const service =
    await serviceManagementService.findActiveById(id);

  response.status(200).json({
    service,
  });
};

export const listAdminServices: RequestHandler = async (
  _request,
  response,
) => {
  const services =
    await serviceManagementService.listAll();

  response.status(200).json({
    services,
  });
};

export const getAdminService: RequestHandler = async (
  _request,
  response,
) => {
  const { id } = response.locals.params as {
    id: string;
  };

  const service =
    await serviceManagementService.findById(id);

  response.status(200).json({
    service,
  });
};

export const createService: RequestHandler = async (
  _request,
  response,
) => {
  const input =
    response.locals.body as CreateServiceInput;

  const service =
    await serviceManagementService.create(input);

  response.status(201).json({
    service,
  });
};

export const updateService: RequestHandler = async (
  _request,
  response,
) => {
  const { id } = response.locals.params as {
    id: string;
  };

  const input =
    response.locals.body as UpdateServiceInput;

  const service =
    await serviceManagementService.update(id, input);

  response.status(200).json({
    service,
  });
};