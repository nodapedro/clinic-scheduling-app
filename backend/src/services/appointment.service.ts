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

import type { EntityManager } from "typeorm";

import { UserRole } from "../enums/user-role.enum.js";

import { UserAccount } from "../entities/user-account.entity.js";

import type { PublicUser } from "../types/auth.types.js";

import type {
  AppointmentListQuery,
  UpdateAppointmentStatusInput,
} from "../validators/appointment.schema.js";

import type {
  AppointmentDetailsResponse,
  AppointmentListResponse,
} from "../types/appointment.types.js";

const APPOINTMENT_DETAILS_SELECT = `
  SELECT
    a.id,
    a.customer_id AS "customerId",
    a.service_id AS "serviceId",
    a.starts_at AS "startsAt",
    a.ends_at AS "endsAt",
    a.status,
    a.price_snapshot AS "priceSnapshot",
    a.duration_snapshot AS "durationSnapshot",
    a.created_at AS "createdAt",
    a.updated_at AS "updatedAt",
    s.name AS "serviceName",
    u.full_name AS "customerName",
    u.phone AS "customerPhone"
  FROM appointments a
  JOIN services s ON s.id = a.service_id
  JOIN user_accounts u ON u.id = a.customer_id
`;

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

  async list(
    actor: PublicUser,
    input: AppointmentListQuery,
  ): Promise<AppointmentListResponse> {
    const customerId = actor.role === UserRole.CUSTOMER ? actor.id : null;

    const parameters = [
      customerId,
      input.status ?? null,
      input.date ?? null,
      schedulingConfig.timezone,
    ];

    const conditions = `
    WHERE ($1::uuid IS NULL OR a.customer_id = $1::uuid)
      AND ($2::varchar IS NULL OR a.status = $2::varchar)
      AND (
        $3::date IS NULL
        OR (
          a.starts_at >= (
            $3::date::timestamp AT TIME ZONE $4::text
          )
          AND a.starts_at < (
            ($3::date + 1)::timestamp AT TIME ZONE $4::text
          )
        )
      )
  `;

    return AppDataSource.transaction("REPEATABLE READ", async (manager) => {
      const counts = (await manager.query(
        `
          SELECT COUNT(*) AS total
          FROM appointments a
          ${conditions}
        `,
        parameters,
      )) as { total: string }[];

      const total = Number(counts[0].total);

      const offset = (input.page - 1) * input.limit;

      const appointments = (await manager.query(
        `
          ${APPOINTMENT_DETAILS_SELECT}
          ${conditions}
          ORDER BY a.starts_at DESC, a.id DESC
          LIMIT $5 OFFSET $6
        `,
        [...parameters, input.limit, offset],
      )) as AppointmentDetailsResponse[];

      return {
        appointments,
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: Math.ceil(total / input.limit),
        },
      };
    });
  }

  private appointmentNotFound(): AppError {
    return new AppError(
      404,
      "APPOINTMENT_NOT_FOUND",
      "The requested appointment does not exist.",
    );
  }

  private async findDetails(
    manager: EntityManager,
    actor: PublicUser,
    id: string,
  ): Promise<AppointmentDetailsResponse> {
    const customerId = actor.role === UserRole.CUSTOMER ? actor.id : null;

    const appointments = (await manager.query(
      `
      ${APPOINTMENT_DETAILS_SELECT}
      WHERE a.id = $1
        AND (
          $2::uuid IS NULL
          OR a.customer_id = $2::uuid
        )
    `,
      [id, customerId],
    )) as AppointmentDetailsResponse[];

    const appointment = appointments[0];

    if (!appointment) {
      throw this.appointmentNotFound();
    }

    return appointment;
  }

  async findById(
    actor: PublicUser,
    id: string,
  ): Promise<AppointmentDetailsResponse> {
    return this.findDetails(AppDataSource.manager, actor, id);
  }

  private validateStatusTransition(
    appointment: AppointmentDetailsResponse,
    targetStatus: AppointmentStatus,
    now: Date,
  ): void {
    const allowedTransitions: Record<
      AppointmentStatus,
      readonly AppointmentStatus[]
    > = {
      [AppointmentStatus.PENDING]: [
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.CANCELLED,
      ],

      [AppointmentStatus.CONFIRMED]: [
        AppointmentStatus.CANCELLED,
        AppointmentStatus.COMPLETED,
      ],

      [AppointmentStatus.CANCELLED]: [],

      [AppointmentStatus.COMPLETED]: [],
    };

    const allowed = allowedTransitions[appointment.status];

    if (!allowed.includes(targetStatus)) {
      throw new AppError(
        409,
        "INVALID_APPOINTMENT_STATUS_TRANSITION",
        "The requested appointment status transition is not allowed.",
      );
    }

    if (
      targetStatus === AppointmentStatus.CONFIRMED &&
      now.getTime() >= appointment.endsAt.getTime()
    ) {
      throw new AppError(
        409,
        "APPOINTMENT_ALREADY_ENDED",
        "An ended appointment cannot be confirmed.",
      );
    }

    if (
      targetStatus === AppointmentStatus.COMPLETED &&
      now.getTime() < appointment.endsAt.getTime()
    ) {
      throw new AppError(
        409,
        "APPOINTMENT_NOT_ENDED",
        "The appointment cannot be completed before its scheduled end.",
      );
    }
  }

  private async changeStatus(
    actor: PublicUser,
    id: string,
    targetStatus: AppointmentStatus,
  ): Promise<AppointmentDetailsResponse> {
    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);

      const currentActor = await manager.getRepository(UserAccount).findOneBy({
        id: actor.id,
        isActive: true,
      });

      if (!currentActor) {
        throw new AppError(401, "UNAUTHORIZED", "Authentication is required.");
      }

      if (
        currentActor.role !== actor.role ||
        (currentActor.role !== UserRole.ADMIN &&
          currentActor.role !== UserRole.CUSTOMER)
      ) {
        throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
      }

      const isCustomer = currentActor.role === UserRole.CUSTOMER;

      if (isCustomer && targetStatus !== AppointmentStatus.CANCELLED) {
        throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
      }

      const appointment = await this.findDetails(manager, actor, id);

      // Repeated requests do not modify the record.

      if (appointment.status === targetStatus) {
        return appointment;
      }

      const now = new Date();

      this.validateStatusTransition(appointment, targetStatus, now);

      if (isCustomer && now.getTime() >= appointment.startsAt.getTime()) {
        throw new AppError(
          409,
          "APPOINTMENT_CANCELLATION_NOT_ALLOWED",
          "Customers cannot cancel appointments that have already started.",
        );
      }

      await manager.query(
        `
          UPDATE appointments
          SET
            status = $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
            AND (
              $3::uuid IS NULL
              OR customer_id = $3::uuid
            )
        `,
        [targetStatus, id, isCustomer ? actor.id : null],
      );

      return this.findDetails(manager, actor, id);
    });
  }

  async cancelOwn(
    actor: PublicUser,
    id: string,
  ): Promise<AppointmentDetailsResponse> {
    if (actor.role !== UserRole.CUSTOMER) {
      throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
    }

    return this.changeStatus(actor, id, AppointmentStatus.CANCELLED);
  }

  async updateStatus(
    actor: PublicUser,
    id: string,
    input: UpdateAppointmentStatusInput,
  ): Promise<AppointmentDetailsResponse> {
    if (actor.role !== UserRole.ADMIN) {
      throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
    }

    return this.changeStatus(actor, id, input.status);
  }
}

export const appointmentService = new AppointmentService();
