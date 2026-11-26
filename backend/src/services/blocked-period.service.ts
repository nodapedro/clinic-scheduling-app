import { AppDataSource } from "../config/data-source.js";
import { BlockedPeriod } from "../entities/blocked-period.entity.js";
import { AppError } from "../errors/app-error.js";

import type {
  CreateBlockedPeriodInput,
  UpdateBlockedPeriodInput,
} from "../validators/blocked-period.schema.js";

import { acquireSchedulingLock } from "../utils/scheduling-lock.js";

export class BlockedPeriodManagementService {
  private get repository() {
    return AppDataSource.getRepository(BlockedPeriod);
  }

  private notFound(): AppError {
    return new AppError(
      404,
      "BLOCKED_PERIOD_NOT_FOUND",
      "The requested blocked period does not exist.",
    );
  }

  private validateInterval(startsAt: Date, endsAt: Date): void {
    if (
      !Number.isFinite(startsAt.getTime()) ||
      !Number.isFinite(endsAt.getTime()) ||
      startsAt.getTime() >= endsAt.getTime()
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request validation failed.",
        [
          {
            field: "endsAt",
            code: "INVALID_BLOCKED_PERIOD_INTERVAL",
          },
        ],
      );
    }
  }

  async listAll(): Promise<BlockedPeriod[]> {
    return this.repository.find({
      order: {
        startsAt: "ASC",
        id: "ASC",
      },
    });
  }

  async findById(id: string): Promise<BlockedPeriod> {
    const blockedPeriod = await this.repository.findOneBy({ id });

    if (!blockedPeriod) {
      throw this.notFound();
    }

    return blockedPeriod;
  }

  async create(input: CreateBlockedPeriodInput): Promise<BlockedPeriod> {
    this.validateInterval(input.startsAt, input.endsAt);

    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(BlockedPeriod);

      const blockedPeriod = repository.create({
        title: input.title,
        description: input.description ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        isActive: true,
      });

      return repository.save(blockedPeriod);
    });
  }

  async update(
    id: string,
    input: UpdateBlockedPeriodInput,
  ): Promise<BlockedPeriod> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const repository = manager.getRepository(BlockedPeriod);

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

      this.validateInterval(current.startsAt, current.endsAt);

      return repository.save(current);
    });
  }
}

export const blockedPeriodService = new BlockedPeriodManagementService();
