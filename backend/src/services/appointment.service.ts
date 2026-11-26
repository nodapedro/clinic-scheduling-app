import { AppDataSource } from "../config/data-source.js";
import { schedulingConfig } from "../config/scheduling.js";

import { Service } from "../entities/service.entity.js";
import { AppointmentStatus } from "../enums/appointment-status.enum.js";
import { AppError } from "../errors/app-error.js";

import { addCalendarDays, getClinicDate } from "../utils/clinic-time.js";

import { acquireSchedulingLock } from "../utils/scheduling-lock.js";

import { availabilityService } from "./availability.service.js";

import type { CreateAppointmentInput } from "../validators/appointment.schema.js";

import type { AppointmentResponse } from "../types/appointment.types.js";

export class AppointmentService {
  private validateStart(startsAt: Date, now: Date): void {
    const date = getClinicDate(startsAt);
    const today = getClinicDate(now);

    const latestDate = addCalendarDays(
      today,
      schedulingConfig.bookingHorizonDays,
    );

    if (
      startsAt.getTime() <= now.getTime() ||
      date < today ||
      date > latestDate
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request validation failed.",
        [
          {
            field: "startsAt",
            code: "DATE_OUTSIDE_BOOKING_WINDOW",
          },
        ],
      );
    }
  }

  async create(
    customerId: string,
    input: CreateAppointmentInput,
  ): Promise<AppointmentResponse> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const now = new Date();

      this.validateStart(input.startsAt, now);

      const service = await manager.getRepository(Service).findOneBy({
        id: input.serviceId,
        isActive: true,
      });

      if (!service) {
        throw new AppError(
          404,
          "SERVICE_NOT_FOUND",
          "The requested service does not exist.",
        );
      }

      const availability = await availabilityService.calculateForDate(
        manager,
        {
          serviceId: service.id,
          date: getClinicDate(input.startsAt),
        },
        now,
      );

      const slot = availability.slots.find(
        (item) => item.startsAt.getTime() === input.startsAt.getTime(),
      );

      if (!slot) {
        throw new AppError(
          409,
          "APPOINTMENT_CONFLICT",
          "The requested time slot is unavailable.",
        );
      }

      this.validateStart(slot.startsAt, new Date());

      const appointments = (await manager.query(
        `
              INSERT INTO appointments (
                customer_id,
                service_id,
                starts_at,
                ends_at,
                status,
                price_snapshot,
                duration_snapshot
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7)
              RETURNING
                id,
                customer_id AS "customerId",
                service_id AS "serviceId",
                starts_at AS "startsAt",
                ends_at AS "endsAt",
                status,
                price_snapshot AS "priceSnapshot",
                duration_snapshot AS "durationSnapshot",
                created_at AS "createdAt",
                updated_at AS "updatedAt"
            `,
        [
          customerId,
          service.id,
          slot.startsAt,
          slot.endsAt,
          AppointmentStatus.PENDING,
          service.price,
          service.durationMinutes,
        ],
      )) as AppointmentResponse[];

      return appointments[0];
    });
  }
}

export const appointmentService = new AppointmentService();
