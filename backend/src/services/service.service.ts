import { AppDataSource } from "../config/data-source.js";
import { Service } from "../entities/service.entity.js";
import { AppError } from "../errors/app-error.js";

import type {
  CreateServiceInput,
  UpdateServiceInput,
} from "../validators/service.schema.js";

import { acquireSchedulingLock } from "../utils/scheduling-lock.js";

export class ServiceManagementService {
  private get repository() {
    return AppDataSource.getRepository(Service);
  }

  private serviceNotFound(): AppError {
    return new AppError(
      404,
      "SERVICE_NOT_FOUND",
      "The requested service does not exist.",
    );
  }

  async listActive(): Promise<Service[]> {
    return this.repository.find({
      where: {
        isActive: true,
      },
      order: {
        name: "ASC",
        id: "ASC",
      },
    });
  }

  async findActiveById(id: string): Promise<Service> {
    const service = await this.repository.findOneBy({
      id,
      isActive: true,
    });

    if (!service) {
      throw this.serviceNotFound();
    }

    return service;
  }

  async listAll(): Promise<Service[]> {
    return this.repository.find({
      order: {
        name: "ASC",
        id: "ASC",
      },
    });
  }

  async findById(id: string): Promise<Service> {
    const service = await this.repository.findOneBy({
      id,
    });

    if (!service) {
      throw this.serviceNotFound();
    }

    return service;
  }

  async create(input: CreateServiceInput): Promise<Service> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(Service);

      const service = repository.create({
        name: input.name,
        description: input.description ?? null,
        durationMinutes: input.durationMinutes,
        price: input.price,
        isActive: true,
      });

      return repository.save(service);
    });
  }

  async update(id: string, input: UpdateServiceInput): Promise<Service> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(Service);

      const result = await repository.update({ id }, input);

      if (result.affected === 0) {
        throw new AppError(
          404,
          "SERVICE_NOT_FOUND",
          "The requested service does not exist.",
        );
      }

      const service = await repository.findOneBy({
        id,
      });

      if (!service) {
        throw new AppError(
          404,
          "SERVICE_NOT_FOUND",
          "The requested service does not exist.",
        );
      }

      return service;
    });
  }
}

export const serviceManagementService = new ServiceManagementService();
