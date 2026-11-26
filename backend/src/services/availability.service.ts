import { In, LessThan, MoreThan } from "typeorm";

import { AppDataSource } from "../config/data-source.js";

import { schedulingConfig } from "../config/scheduling.js";

import { Service } from "../entities/service.entity.js";

import { BusinessHour } from "../entities/business-hour.entity.js";

import { BlockedPeriod } from "../entities/blocked-period.entity.js";

import { Appointment } from "../entities/appointment.entity.js";

import { AppointmentStatus } from "../enums/appointment-status.enum.js";

import { AppError } from "../errors/app-error.js";

import {
  addCalendarDays,
  getClinicDate,
  getWeekday,
} from "../utils/clinic-time.js";

import { calculateAvailableSlots } from "../utils/availability.js";

import type { TimeInterval } from "../utils/availability.js";

import type { AvailabilityQuery } from "../validators/availability.schema.js";

interface AvailabilityResponse {
  serviceId: string;
  date: string;
  timezone: string;
  durationMinutes: number;
  slotIntervalMinutes: number;
  slots: TimeInterval[];
}

export class AvailabilityService {
  private validateDate(date: string, now: Date): void {
    const today = getClinicDate(now);

    const latestDate = addCalendarDays(
      today,
      schedulingConfig.bookingHorizonDays,
    );

    if (date < today || date > latestDate) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request validation failed.",
        [
          {
            field: "date",
            code: "DATE_OUTSIDE_BOOKING_WINDOW",
          },
        ],
      );
    }
  }

  async getAvailability(
    input: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const now = new Date();

    this.validateDate(input.date, now);

    const weekday = getWeekday(input.date);

    // A conservative UTC search window around
    // the requested local calendar date.
    const searchStart = new Date(
      `${addCalendarDays(input.date, -1)}T00:00:00.000Z`,
    );

    const searchEnd = new Date(
      `${addCalendarDays(input.date, 2)}T00:00:00.000Z`,
    );

    return AppDataSource.transaction("REPEATABLE READ", async (manager) => {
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

      const response: AvailabilityResponse = {
        serviceId: service.id,
        date: input.date,
        timezone: schedulingConfig.timezone,
        durationMinutes: service.durationMinutes,
        slotIntervalMinutes: schedulingConfig.slotIntervalMinutes,
        slots: [],
      };

      const operatingPeriods = await manager.getRepository(BusinessHour).find({
        where: {
          weekday,
          isActive: true,
        },
        order: {
          opensAt: "ASC",
        },
      });

      if (operatingPeriods.length === 0) {
        return response;
      }

      const blockedPeriods = await manager.getRepository(BlockedPeriod).find({
        select: {
          startsAt: true,
          endsAt: true,
        },
        where: {
          isActive: true,
          startsAt: LessThan(searchEnd),
          endsAt: MoreThan(searchStart),
        },
      });

      const appointments = await manager.getRepository(Appointment).find({
        select: {
          startsAt: true,
          endsAt: true,
        },
        where: {
          status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
          startsAt: LessThan(searchEnd),
          endsAt: MoreThan(searchStart),
        },
      });

      response.slots = calculateAvailableSlots({
        date: input.date,
        durationMinutes: service.durationMinutes,
        operatingPeriods,
        unavailablePeriods: [...blockedPeriods, ...appointments],
        now,
      });

      return response;
    });
  }
}

export const availabilityService = new AvailabilityService();
