import type { EntityManager } from "typeorm";

import { AppDataSource } from "../config/data-source.js";
import { schedulingConfig } from "../config/scheduling.js";
import { Service } from "../entities/service.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { AppointmentStatus } from "../enums/appointment-status.enum.js";
import { UserRole } from "../enums/user-role.enum.js";
import { AppError } from "../errors/app-error.js";
import { addCalendarDays, getClinicDate } from "../utils/clinic-time.js";
import { groupedAppointmentPageWindow } from "../utils/appointment-page-window.js";
import { acquireSchedulingLock } from "../utils/scheduling-lock.js";
import { availabilityService } from "./availability.service.js";
import type { PublicUser } from "../types/auth.types.js";
import type {
  CreateAppointmentInput,
  AppointmentListQuery,
  AdminAppointmentListQuery,
  AppointmentCalendarQuery,
  UpdateAppointmentStatusInput,
} from "../validators/appointment.schema.js";
import type {
  AppointmentResponse,
  AppointmentDetailsResponse,
  AppointmentListResponse,
  AppointmentCalendarResponse,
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
  private resolveCustomerScope(actor: PublicUser): string | null {
    switch (actor.role) {
      case UserRole.CUSTOMER:
        return actor.id;
      case UserRole.ADMIN:
        return null;
      default:
        throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
    }
  }

  private requireActorRole(actor: PublicUser, expectedRole: UserRole): void {
    if (actor.role !== expectedRole) {
      throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
    }
  }

  private async requireCurrentActor(
    manager: EntityManager,
    actor: PublicUser,
  ): Promise<void> {
    this.resolveCustomerScope(actor);

    const currentActor = await manager.getRepository(UserAccount).findOne({
      where: { id: actor.id, isActive: true },
      lock: { mode: "pessimistic_read" },
    });

    if (!currentActor) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication is required.");
    }

    if (currentActor.role !== actor.role) {
      throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
    }
  }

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
        [{ field: "startsAt", code: "DATE_OUTSIDE_BOOKING_WINDOW" }],
      );
    }
  }

  async create(
    actor: PublicUser,
    input: CreateAppointmentInput,
  ): Promise<AppointmentResponse> {
    this.requireActorRole(actor, UserRole.CUSTOMER);

    return AppDataSource.transaction("READ COMMITTED", async (manager) => {
      await acquireSchedulingLock(manager);
      await this.requireCurrentActor(manager, actor);
      const customerId = actor.id;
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
        { serviceId: service.id, date: getClinicDate(input.startsAt) },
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
      // The existing transaction-wide scheduling lock serializes all booking writes.
      const counts = await manager.query(
        `SELECT COUNT(*)::int AS total FROM appointments
         WHERE customer_id = $1 AND status IN ('PENDING', 'CONFIRMED') AND starts_at > $2`,
        [customerId, new Date()],
      ) as { total: number }[];
      if (counts[0].total >= schedulingConfig.maxActiveFutureAppointments) {
        throw new AppError(409, "APPOINTMENT_LIMIT_REACHED", "The maximum number of future active appointments has been reached.");
      }

      const appointments = (await manager.query(
        `
          INSERT INTO appointments (
            customer_id, service_id, starts_at, ends_at,
            status, price_snapshot, duration_snapshot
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
    input: AppointmentListQuery | AdminAppointmentListQuery,
  ): Promise<AppointmentListResponse> {
    const customerId = this.resolveCustomerScope(actor);
    const search = actor.role === UserRole.ADMIN && "search" in input ? input.search ?? null : null;
    const priority = actor.role === UserRole.CUSTOMER ||
      (actor.role === UserRole.ADMIN && (!("sort" in input) || input.sort === "priority"));
    const parameters = [
      customerId,
      input.status ?? null,
      input.date ?? null,
      schedulingConfig.timezone,
      search,
    ];
    const conditions = `
      WHERE ($1::uuid IS NULL OR a.customer_id = $1::uuid)
        AND ($2::varchar IS NULL OR a.status = $2::varchar)
        AND (
          $3::date IS NULL
          OR (
            a.starts_at >= ($3::date::timestamp AT TIME ZONE $4::text)
            AND a.starts_at < (($3::date + 1)::timestamp AT TIME ZONE $4::text)
          )
        )
        AND ($5::text IS NULL OR
          strpos(translate(lower(u.full_name || ' ' || s.name), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                 translate(lower($5::text), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')) > 0
          OR ($5::text ~ '^[0-9 ()+.-]+$' AND regexp_replace($5::text, '[^0-9]', '', 'g') <> ''
              AND strpos(regexp_replace(u.phone, '[^0-9]', '', 'g'), regexp_replace($5::text, '[^0-9]', '', 'g')) > 0))
    `;
    const ordering = priority ? `
      CASE WHEN a.status IN ('PENDING','CONFIRMED') AND a.starts_at <= CURRENT_TIMESTAMP AND a.ends_at > CURRENT_TIMESTAMP THEN 0
           WHEN a.status IN ('PENDING','CONFIRMED') AND a.starts_at > CURRENT_TIMESTAMP THEN 1
           WHEN a.status IN ('PENDING','CONFIRMED') THEN 2 ELSE 3 END,
      CASE WHEN a.status IN ('PENDING','CONFIRMED') AND a.ends_at > CURRENT_TIMESTAMP THEN a.starts_at END ASC,
      a.starts_at DESC, a.id DESC` : 'a.starts_at DESC, a.id DESC';

    return AppDataSource.transaction("REPEATABLE READ", async (manager) => {
      const counts = (await manager.query(
        `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE a.status IN ('PENDING','CONFIRMED')) AS active FROM appointments a JOIN services s ON s.id = a.service_id JOIN user_accounts u ON u.id = a.customer_id ${conditions}`,
        parameters,
      )) as { total: string; active: string }[];
      const total = Number(counts[0].total);
      const columns = priority && !input.status ? input.groupedColumns : undefined;
      const baseLimit = columns === undefined ? input.limit : 3 * columns;
      const active = Number(counts[0].active);
      const pageWindow = columns !== undefined
        ? groupedAppointmentPageWindow(input.page, active, total - active, columns, actor.role === UserRole.CUSTOMER ? 'customer' : 'admin')
        : { offset: (input.page - 1) * baseLimit, limit: baseLimit, totalPages: Math.ceil(total / baseLimit) };
      const appointments = (await manager.query(
        `
          ${APPOINTMENT_DETAILS_SELECT}
          ${conditions}
          ORDER BY ${ordering}
          LIMIT $6 OFFSET $7
        `,
        [...parameters, pageWindow.limit, pageWindow.offset],
      )) as AppointmentDetailsResponse[];

      return {
        appointments,
        pagination: {
          page: input.page,
          limit: baseLimit,
          total,
          totalPages: pageWindow.totalPages,
        },
      };
    });
  }

  async calendar(actor: PublicUser, input: AppointmentCalendarQuery): Promise<AppointmentCalendarResponse> {
    this.requireActorRole(actor, UserRole.ADMIN);
    const days = await AppDataSource.manager.query(
      `SELECT to_char(a.starts_at AT TIME ZONE $3::text, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
       FROM appointments a
       WHERE a.starts_at >= ($1::date::timestamp AT TIME ZONE $3::text)
         AND a.starts_at < (($2::date + 1)::timestamp AT TIME ZONE $3::text)
       GROUP BY 1 ORDER BY 1`,
      [input.from, input.to, schedulingConfig.timezone],
    ) as { date: string; count: number }[];
    return { ...input, timezone: schedulingConfig.timezone, days };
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
    const customerId = this.resolveCustomerScope(actor);
    const appointments = (await manager.query(
      `
        ${APPOINTMENT_DETAILS_SELECT}
        WHERE a.id = $1
          AND ($2::uuid IS NULL OR a.customer_id = $2::uuid)
      `,
      [id, customerId],
    )) as AppointmentDetailsResponse[];
    const appointment = appointments[0];
    if (!appointment) throw this.appointmentNotFound();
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

    if (!allowedTransitions[appointment.status].includes(targetStatus)) {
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
      await this.requireCurrentActor(manager, actor);
      const customerId = this.resolveCustomerScope(actor);
      const isCustomer = actor.role === UserRole.CUSTOMER;

      if (isCustomer && targetStatus !== AppointmentStatus.CANCELLED) {
        throw new AppError(403, "FORBIDDEN", "Access is forbidden.");
      }
      const appointment = await this.findDetails(manager, actor, id);
      if (appointment.status === targetStatus) return appointment;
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
          SET status = $1, updated_at = CURRENT_TIMESTAMP
          WHERE id = $2 AND ($3::uuid IS NULL OR customer_id = $3::uuid)
        `,
        [targetStatus, id, customerId],
      );
      return this.findDetails(manager, actor, id);
    });
  }

  async cancelOwn(
    actor: PublicUser,
    id: string,
  ): Promise<AppointmentDetailsResponse> {
    this.requireActorRole(actor, UserRole.CUSTOMER);
    return this.changeStatus(actor, id, AppointmentStatus.CANCELLED);
  }

  async updateStatus(
    actor: PublicUser,
    id: string,
    input: UpdateAppointmentStatusInput,
  ): Promise<AppointmentDetailsResponse> {
    this.requireActorRole(actor, UserRole.ADMIN);
    return this.changeStatus(actor, id, input.status);
  }
}

export const appointmentService = new AppointmentService();
