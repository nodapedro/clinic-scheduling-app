import { In, LessThan, MoreThan } from "typeorm";
import type { EntityManager } from "typeorm";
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
import type {
  AvailabilityQuery,
  AvailabilityDatesQuery,
} from "../validators/availability.schema.js";

interface AvailabilityResponse {
  serviceId: string;
  date: string;
  timezone: string;
  durationMinutes: number;
  slotIntervalMinutes: number;
  slots: TimeInterval[];
}

interface AvailabilityDatesResponse extends AvailabilityDatesQuery {
  timezone: string;
  availableDates: string[];
}

interface AvailabilitySnapshot {
  service: Service;
  hours: BusinessHour[];
  unavailable: TimeInterval[];
}

export class AvailabilityService {
  private validateDate(date: string, now: Date, field = "date"): void {
    const today = getClinicDate(now);
    if (
      date < today ||
      date > addCalendarDays(today, schedulingConfig.bookingHorizonDays)
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request validation failed.",
        [{ field, code: "DATE_OUTSIDE_BOOKING_WINDOW" }],
      );
    }
  }

  private async loadSnapshot(
    manager: EntityManager,
    serviceId: string,
    from: string,
    to: string,
  ): Promise<AvailabilitySnapshot> {
    const service = await manager
      .getRepository(Service)
      .findOneBy({ id: serviceId, isActive: true });
    if (!service)
      throw new AppError(
        404,
        "SERVICE_NOT_FOUND",
        "The requested service does not exist.",
      );
    const hours = await manager
      .getRepository(BusinessHour)
      .find({ where: { isActive: true }, order: { opensAt: "ASC" } });
    // UTC padding covers the entire local date range, including offset transitions.
    const searchStart = new Date(`${addCalendarDays(from, -1)}T00:00:00.000Z`);
    const searchEnd = new Date(`${addCalendarDays(to, 2)}T00:00:00.000Z`);
    const blocked = await manager
      .getRepository(BlockedPeriod)
      .find({
        select: { startsAt: true, endsAt: true },
        where: {
          isActive: true,
          startsAt: LessThan(searchEnd),
          endsAt: MoreThan(searchStart),
        },
      });
    const booked = await manager
      .getRepository(Appointment)
      .find({
        select: { startsAt: true, endsAt: true },
        where: {
          status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
          startsAt: LessThan(searchEnd),
          endsAt: MoreThan(searchStart),
        },
      });
    return { service, hours, unavailable: [...blocked, ...booked] };
  }

  private slotsForDate(
    snapshot: AvailabilitySnapshot,
    date: string,
    now: Date,
    firstOnly = false,
  ): TimeInterval[] {
    const weekday = getWeekday(date);
    if (schedulingConfig.closedWeekdays.includes(weekday)) return [];
    return calculateAvailableSlots({
      date,
      durationMinutes: snapshot.service.durationMinutes,
      operatingPeriods: snapshot.hours.filter(
        (hour) => hour.weekday === weekday,
      ),
      unavailablePeriods: snapshot.unavailable,
      now,
      firstOnly,
    });
  }

  async getAvailability(
    input: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    return AppDataSource.transaction("REPEATABLE READ", (manager) =>
      this.calculateForDate(manager, input, new Date()),
    );
  }

  async calculateForDate(
    manager: EntityManager,
    input: AvailabilityQuery,
    now: Date,
  ): Promise<AvailabilityResponse> {
    this.validateDate(input.date, now);
    const snapshot = await this.loadSnapshot(
      manager,
      input.serviceId,
      input.date,
      input.date,
    );
    return {
      serviceId: snapshot.service.id,
      date: input.date,
      timezone: schedulingConfig.timezone,
      durationMinutes: snapshot.service.durationMinutes,
      slotIntervalMinutes: schedulingConfig.slotIntervalMinutes,
      slots: this.slotsForDate(snapshot, input.date, now),
    };
  }

  async getAvailableDates(
    input: AvailabilityDatesQuery,
  ): Promise<AvailabilityDatesResponse> {
    return AppDataSource.transaction("REPEATABLE READ", async (manager) => {
      const now = new Date();
      this.validateDate(input.from, now, "from");
      this.validateDate(input.to, now, "to");
      const snapshot = await this.loadSnapshot(
        manager,
        input.serviceId,
        input.from,
        input.to,
      );
      const availableDates: string[] = [];
      for (
        let date = input.from;
        date <= input.to;
        date = addCalendarDays(date, 1)
      ) {
        if (this.slotsForDate(snapshot, date, now, true).length)
          availableDates.push(date);
      }
      return { ...input, timezone: schedulingConfig.timezone, availableDates };
    });
  }
}
export const availabilityService = new AvailabilityService();
