import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import type { Server } from "node:http";

import { QueryFailedError } from "typeorm";

import { createApp } from "../app.js";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { closeSessionStore } from "../config/session.js";

import { Service } from "../entities/service.entity.js";
import { BusinessHour } from "../entities/business-hour.entity.js";
import { BlockedPeriod } from "../entities/blocked-period.entity.js";
import { Appointment } from "../entities/appointment.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";

import { UserRole } from "../enums/user-role.enum.js";

import { AppointmentStatus } from "../enums/appointment-status.enum.js";

import {
  addCalendarDays,
  getClinicDate,
  getWeekday,
} from "../utils/clinic-time.js";

import { hashPassword } from "../utils/password.js";

import { utc, interval, login, sessionIds } from "./scheduling-tests/helpers.js";
import type { SchedulingContext } from "./scheduling-tests/helpers.js";
import { checkAlgorithm } from "./scheduling-tests/availability-algorithm.js";
import { checkAvailabilityHttp } from "./scheduling-tests/availability-http.js";
import { checkAppointmentCreation } from "./scheduling-tests/appointment-creation.js";
import { checkAppointmentManagement } from "./scheduling-tests/appointment-management.js";
import { checkResourceOwnership } from "./scheduling-tests/resource-ownership.js";
import { checkSchedulingConcurrency } from "./scheduling-tests/scheduling-concurrency.js";

async function checkIntegration(): Promise<void> {
  const testId = randomUUID();

  const serviceId = randomUUID();
  const otherServiceId = randomUUID();

  const customerId = randomUUID();
  const adminId = randomUUID();
  const otherCustomerId = randomUUID();

  const hoursIds = Array.from({ length: 3 }, () => randomUUID());

  const blockedIds = Array.from({ length: 3 }, () => randomUUID());

  const appointmentIds = Array.from({ length: 4 }, () => randomUUID());

  const customerEmail = `availability-customer-${testId}@example.com`;

  const adminEmail = `availability-admin-${testId}@example.com`;

  const otherCustomerEmail = `availability-other-customer-${testId}@example.com`;

  const password = "A secure availability test passphrase";

  const today = getClinicDate();

  const tomorrow = addCalendarDays(today, 1);
  const date = getWeekday(tomorrow) === 0 ? addCalendarDays(tomorrow, 1) : tomorrow;

  const weekday = getWeekday(date);

  let server: Server | undefined;
  let fixturesStarted = false;

  try {
    await AppDataSource.initialize();

    // Prevent interference with existing schedules.

    assert.equal(
      await AppDataSource.getRepository(BusinessHour).count(),
      0,
      "Availability tests require an empty business_hours table.",
    );

    assert.equal(
      await AppDataSource.getRepository(BlockedPeriod).count(),
      0,
      "Availability tests require an empty blocked_periods table.",
    );

    assert.equal(
      await AppDataSource.getRepository(Appointment).count(),
      0,
      "Availability tests require an empty appointments table.",
    );

    fixturesStarted = true;
    const services = AppDataSource.getRepository(Service);

    await services.insert([
      {
        id: serviceId,
        name: `Availability Test ${testId}`,
        durationMinutes: 60,
        price: "120.00",
        isActive: true,
      },
      {
        id: otherServiceId,
        name: `Other Service Test ${testId}`,
        durationMinutes: 60,
        price: "150.00",
        isActive: true,
      },
    ]);

    const passwordHash = await hashPassword(password);

    await AppDataSource.getRepository(UserAccount).insert([
      {
        id: customerId,
        fullName: "Availability Test Customer",
        email: customerEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
      },
      {
        id: adminId,
        fullName: "Availability Test Administrator",
        email: adminEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      },
      {
        id: otherCustomerId,
        fullName: "Availability Other Test Customer",
        email: otherCustomerEmail,
        phone: "43988888888",
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
      },
    ]);

    await AppDataSource.getRepository(BusinessHour).insert([
      {
        id: hoursIds[0],
        weekday,
        opensAt: "08:00",
        closesAt: "12:00",
        isActive: true,
      },
      {
        id: hoursIds[1],
        weekday,
        opensAt: "12:00",
        closesAt: "14:00",
        isActive: true,
      },
      {
        id: hoursIds[2],
        weekday,
        opensAt: "14:00",
        closesAt: "18:00",
        isActive: false,
      },
    ]);

    await AppDataSource.getRepository(BlockedPeriod).insert([
      {
        id: blockedIds[0],
        title: "Availability Test Block",
        ...interval(date, "12:00", "13:00"),
        isActive: true,
      },
      {
        id: blockedIds[1],
        title: "Availability Test Overlap",
        ...interval(date, "12:30", "13:30"),
        isActive: true,
      },
      {
        id: blockedIds[2],
        title: "Availability Test Inactive",
        ...interval(date, "08:00", "09:00"),
        isActive: false,
      },
    ]);

    const appointmentFixtures = [
      {
        id: appointmentIds[0],
        start: "09:00",
        end: "10:00",
        status: AppointmentStatus.CONFIRMED,
      },
      {
        id: appointmentIds[1],
        start: "11:00",
        end: "12:00",
        status: AppointmentStatus.PENDING,
      },
      {
        id: appointmentIds[2],
        start: "08:00",
        end: "09:00",
        status: AppointmentStatus.CANCELLED,
      },
      {
        id: appointmentIds[3],
        start: "10:00",
        end: "11:00",
        status: AppointmentStatus.COMPLETED,
      },
    ];

    // Seed appointments with known statuses and intervals.

    for (const fixture of appointmentFixtures) {
      await AppDataSource.query(
        `
          INSERT INTO appointments (
            id,
            customer_id,
            service_id,
            starts_at,
            ends_at,
            status,
            price_snapshot,
            duration_snapshot
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `,
        [
          fixture.id,
          customerId,
          otherServiceId,
          utc(date, fixture.start),
          utc(date, fixture.end),
          fixture.status,
          "150.00",
          60,
        ],
      );
    }

    const testServer = createServer(createApp());

    server = testServer;

    await new Promise<void>((resolve, reject) => {
      testServer.once("error", reject);

      testServer.listen(0, "127.0.0.1", () => {
        testServer.removeListener("error", reject);
        resolve();
      });
    });

    const address = testServer.address();

    assert.ok(address && typeof address !== "string");

    const baseUrl = `http://127.0.0.1:${address.port}`;

    const customer = await login(baseUrl, customerEmail, password);

    const admin = await login(baseUrl, adminEmail, password);

    const availabilityPath = (
      requestedDate: string = date,
      requestedServiceId: string = serviceId,
    ): string =>
      "/api/availability" +
      `?serviceId=${requestedServiceId}` +
      `&date=${requestedDate}`;

    const context: SchedulingContext = {
      baseUrl, customer, admin, date, today, serviceId, otherServiceId,
      customerId, otherCustomerId, adminId, customerEmail, otherCustomerEmail,
      adminEmail, password, blockedIds, appointmentIds, hoursIds, services,
      availabilityPath,
    };

    await checkAvailabilityHttp(context);
    // Keep the original availability fixtures, but leave the customer one remaining booking allowance.
    await AppDataSource.query("UPDATE appointments SET customer_id = $1 WHERE id = $2", [otherCustomerId, appointmentIds[0]]);
    const { appointment, secondCustomerSession } = await checkAppointmentCreation(context);
    // Management regression checks exercise existing records, including legacy customers above the new cap.
    await AppDataSource.query("UPDATE appointments SET customer_id = $1 WHERE id = $2", [customerId, appointmentIds[0]]);
    const management = await checkAppointmentManagement(context, appointment, secondCustomerSession);
    await checkResourceOwnership(context, appointment, management);
    await checkSchedulingConcurrency(context);

  } finally {
    try {
      if (server?.listening) {
        const runningServer = server;

        await new Promise<void>((resolve, reject) => {
          runningServer.close((error) => {
            if (error) {
              reject(error);
            } else {
              resolve();
            }
          });
        });
      }
    } finally {
      try {
        if (AppDataSource.isInitialized && fixturesStarted) {
          await AppDataSource.transaction(async (manager) => {
            await manager.query(
              `
                DELETE FROM appointments
                WHERE customer_id = ANY($1::uuid[])
                  AND service_id = ANY($2::uuid[])
              `,
              [[customerId, adminId, otherCustomerId], [serviceId, otherServiceId]],
            );

            await manager.getRepository(Appointment).delete(appointmentIds);

            await manager.getRepository(BlockedPeriod).delete(blockedIds);

            await manager.getRepository(BusinessHour).delete(hoursIds);

            await manager.getRepository(Service).delete([
              serviceId,
              otherServiceId,
            ]);

            if (sessionIds.size > 0) {
              await manager.query(
                `
                  DELETE FROM sessions
                  WHERE sid = ANY($1::varchar[])
                `,
                [[...sessionIds]],
              );
            }

            await manager.getRepository(UserAccount).delete([
              customerId,
              adminId,
              otherCustomerId,
            ]);

            const remainingTestUsers = await manager.getRepository(
              UserAccount,
            )
              .createQueryBuilder("user")
              .where("user.id IN (:...ids)", {
                ids: [customerId, adminId, otherCustomerId],
              })
              .getCount();

            assert.equal(remainingTestUsers, 0);

            const remainingTestAppointments =
              await manager.getRepository(Appointment).count();

            assert.equal(remainingTestAppointments, 0);

          });

          console.log("PASS: Availability integration test data removed.");
        }
      } finally {
        try {
          await closeSessionStore();
        } finally {
          if (AppDataSource.isInitialized) {
            await AppDataSource.destroy();
          }
        }
      }
    }
  }
}

async function main(): Promise<void> {
  if (
    env.isProduction ||
    env.database.name !== "clinic_schedulling_app_test" ||
    !["localhost", "127.0.0.1", "::1"].includes(env.database.host)
  ) {
    throw new Error(
      "Scheduling tests require the dedicated local test database.",
    );
  }

  checkAlgorithm();

  await checkIntegration();

  console.log("All availability tests passed.");
}

main().catch((error: unknown) => {
  console.error("Availability tests failed.");

  if (error instanceof Error) {
    console.error("Error type:", error.name);

    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as {
        code?: string;
        constraint?: string;
        table?: string;
      };

      console.error("Database error:", {
        code: driverError.code,
        constraint: driverError.constraint,
        table: driverError.table,
      });
    }

    if (error instanceof assert.AssertionError) {
      console.error(error.message);

      console.error(error.stack?.split("\n")[1]);
    }
  }

  process.exitCode = 1;
});
