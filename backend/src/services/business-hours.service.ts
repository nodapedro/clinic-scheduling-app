import { AppDataSource } from "../config/data-source.js";
import { BusinessHour } from "../entities/business-hour.entity.js";
import { AppError } from "../errors/app-error.js";

import type {
  CreateBusinessHoursInput,
  UpdateBusinessHoursInput,
} from "../validators/business-hours.schema.js";

import { acquireSchedulingLock } from "../utils/scheduling-lock.js";

type BusinessHoursResponse = Omit<BusinessHour, "opensAt" | "closesAt"> & {
  opensAt: string;
  closesAt: string;
};

export class BusinessHoursManagementService {
  private get repository() {
    return AppDataSource.getRepository(BusinessHour);
  }

  private notFound(): AppError {
    return new AppError(
      404,
      "BUSINESS_HOURS_NOT_FOUND",
      "The requested business hours do not exist.",
    );
  }

  private validateInterval(opensAt: string, closesAt: string): void {
    if (opensAt >= closesAt) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request validation failed.",
        [
          {
            field: "closesAt",
            code: "INVALID_BUSINESS_HOURS_INTERVAL",
          },
        ],
      );
    }
  }

  private toResponse(businessHours: BusinessHour): BusinessHoursResponse {
    return {
      ...businessHours,
      opensAt: businessHours.opensAt.slice(0, 5),
      closesAt: businessHours.closesAt.slice(0, 5),
    };
  }

  async listAll(): Promise<BusinessHoursResponse[]> {
    const businessHours = await this.repository.find({
      order: {
        weekday: "ASC",
        opensAt: "ASC",
        id: "ASC",
      },
    });

    return businessHours.map((item) => this.toResponse(item));
  }

  async findById(id: string): Promise<BusinessHoursResponse> {
    const businessHours = await this.repository.findOneBy({ id });

    if (!businessHours) {
      throw this.notFound();
    }

    return this.toResponse(businessHours);
  }

  async create(
    input: CreateBusinessHoursInput,
  ): Promise<BusinessHoursResponse> {
    this.validateInterval(input.opensAt, input.closesAt);

    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(BusinessHour);

      const businessHours = repository.create({
        weekday: input.weekday,
        opensAt: input.opensAt,
        closesAt: input.closesAt,
        isActive: true,
      });

      const saved = await repository.save(businessHours);

      return this.toResponse(saved);
    });
  }

  async update(
    id: string,
    input: UpdateBusinessHoursInput,
  ): Promise<BusinessHoursResponse> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(BusinessHour);

      const current = await repository.findOne({
        where: { id },
        lock: {
          mode: "pessimistic_write",
        },
      });

      if (!current) {
        throw this.notFound();
      }

      repository.merge(current, input);

      this.validateInterval(
        current.opensAt.slice(0, 5),
        current.closesAt.slice(0, 5),
      );

      const saved = await repository.save(current);

      return this.toResponse(saved);
    });
  }
}

export const businessHoursService = new BusinessHoursManagementService();
