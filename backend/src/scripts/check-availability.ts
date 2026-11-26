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

import { schedulingConfig } from "../config/scheduling.js";

import {
  addCalendarDays,
  clinicTimeToUtc,
  getClinicDate,
  getWeekday,
} from "../utils/clinic-time.js";

import {
  calculateAvailableSlots,
  intervalsOverlap,
  mergeIntervals,
} from "../utils/availability.js";

import type { TimeInterval } from "../utils/availability.js";

import { hashPassword } from "../utils/password.js";

function utc(date: string, time: string): Date {
  const result = clinicTimeToUtc(date, time);

  assert.ok(result);

  return result;
}

function interval(date: string, start: string, end: string): TimeInterval {
  return {
    startsAt: utc(date, start),
    endsAt: utc(date, end),
  };
}

function checkAlgorithm(): void {
  const date = "2030-12-10";

  const now = utc(date, "00:00");

  // 1. Timezone conversion.

  assert.equal(
    utc("2026-12-10", "08:00").toISOString(),
    "2026-12-10T11:00:00.000Z",
  );

  console.log("PASS: Clinic local time converted to UTC.");

  // 2. Local calendar dates.

  assert.equal(getClinicDate(new Date("2026-12-11T02:00:00Z")), "2026-12-10");

  assert.equal(getWeekday("2026-12-10"), 4);

  assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");

  console.log("PASS: Local calendar dates and weekdays calculated correctly.");

  // 3. Half-open intervals.

  assert.equal(
    intervalsOverlap(
      interval(date, "08:00", "09:00"),
      interval(date, "09:00", "10:00"),
    ),
    false,
  );

  assert.equal(
    intervalsOverlap(
      interval(date, "08:00", "10:00"),
      interval(date, "09:00", "11:00"),
    ),
    true,
  );

  console.log("PASS: Interval boundaries and overlaps handled correctly.");

  // 4. Interval merging.

  const merged = mergeIntervals([
    interval(date, "10:00", "12:00"),
    interval(date, "08:00", "10:00"),
    interval(date, "09:00", "11:00"),
    interval(date, "13:00", "18:00"),
  ]);

  assert.deepEqual(merged, [
    interval(date, "08:00", "12:00"),
    interval(date, "13:00", "18:00"),
  ]);

  console.log("PASS: Overlapping and consecutive intervals merged.");

  // 5. Consecutive operating periods and slot alignment.

  const alignedSlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:10",
        closesAt: "09:00",
      },
      {
        opensAt: "09:00",
        closesAt: "10:00",
      },
    ],
    unavailablePeriods: [],
    now,
  });

  assert.deepEqual(alignedSlots, [
    interval(date, "08:15", "09:15"),
    interval(date, "08:30", "09:30"),
    interval(date, "08:45", "09:45"),
    interval(date, "09:00", "10:00"),
  ]);

  console.log("PASS: Slots aligned and consecutive business hours combined.");

  // 6. Unavailability and past slots.

  const filteredSlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:00",
        closesAt: "12:00",
      },
    ],
    unavailablePeriods: [
      interval(date, "09:00", "10:00"),
      interval(date, "09:30", "10:30"),
    ],
    now: utc(date, "08:00"),
  });

  assert.deepEqual(filteredSlots, [
    interval(date, "10:30", "11:30"),
    interval(date, "10:45", "11:45"),
    interval(date, "11:00", "12:00"),
  ]);

  console.log("PASS: Past slots and overlapping unavailable periods excluded.");

  // 7. Closed days and insufficient operating time.

  assert.deepEqual(
    calculateAvailableSlots({
      date,
      durationMinutes: 60,
      operatingPeriods: [],
      unavailablePeriods: [],
      now,
    }),
    [],
  );

  assert.deepEqual(
    calculateAvailableSlots({
      date,
      durationMinutes: 90,
      operatingPeriods: [
        {
          opensAt: "08:00",
          closesAt: "09:00",
        },
      ],
      unavailablePeriods: [],
      now,
    }),
    [],
  );

  console.log(
    "PASS: Closed days and insufficient operating time return no slots.",
  );

  // 8. Multi-day unavailability.

  const previousDay = addCalendarDays(date, -1);

  const multiDaySlots = calculateAvailableSlots({
    date,
    durationMinutes: 60,
    operatingPeriods: [
      {
        opensAt: "08:00",
        closesAt: "12:00",
      },
    ],
    unavailablePeriods: [
      {
        startsAt: utc(previousDay, "18:00"),
        endsAt: utc(date, "10:00"),
      },
    ],
    now,
  });

  assert.equal(
    multiDaySlots[0]?.startsAt.getTime(),
    utc(date, "10:00").getTime(),
  );

  console.log("PASS: Multi-day unavailable periods handled correctly.");
}

interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

interface AvailabilityBody {
  serviceId?: string;
  date?: string;
  timezone?: string;
  durationMinutes?: number;
  slotIntervalMinutes?: number;
  slots?: {
    startsAt: string;
    endsAt: string;
  }[];
  csrfToken?: string;
  error?: {
    code: string;
    details?: {
      field: string;
      code: string;
    }[];
  };
  appointment?: {
    id: string;
    customerId: string;
    serviceId: string;
    startsAt: string;
    endsAt: string;
    status: AppointmentStatus;
    priceSnapshot: string;
    durationSnapshot: number;
    createdAt: string;
    updatedAt: string;
  };
}

const sessionIds = new Set<string>();

async function request(
  baseUrl: string,
  path: string,
  client: TestClient = {},
  method = "GET",
  body?: unknown,
) {
  const headers = new Headers();

  if (client.cookie) {
    headers.set("Cookie", client.cookie);
  }

  if (client.csrfToken) {
    headers.set("X-CSRF-Token", client.csrfToken);
  }

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  for (const header of response.headers.getSetCookie()) {
    if (!header.startsWith(`${env.session.name}=`)) {
      continue;
    }

    const cookie = header.split(";")[0];

    if (cookie === `${env.session.name}=`) {
      client.cookie = undefined;
      continue;
    }

    client.cookie = cookie;

    const value = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1));

    const signatureIndex = value.lastIndexOf(".");

    if (value.startsWith("s:") && signatureIndex > 2) {
      sessionIds.add(value.slice(2, signatureIndex));
    }
  }

  return {
    status: response.status,
    headers: response.headers,
    data: (await response.json()) as AvailabilityBody,
  };
}

async function login(
  baseUrl: string,
  email: string,
  password: string,
): Promise<TestClient> {
  const client: TestClient = {};

  const security = await request(baseUrl, "/api/security/csrf-token", client);

  assert.equal(security.status, 200);
  assert.ok(security.data.csrfToken);

  client.csrfToken = security.data.csrfToken;

  const authentication = await request(
    baseUrl,
    "/api/auth/login",
    client,
    "POST",
    { email, password },
  );

  assert.equal(authentication.status, 200);
  assert.ok(authentication.data.csrfToken);
  assert.ok(client.cookie);

  client.csrfToken = authentication.data.csrfToken;

  return client;
}

async function checkIntegration(): Promise<void> {
  const testId = randomUUID();

  const serviceId = randomUUID();
  const otherServiceId = randomUUID();

  const customerId = randomUUID();
  const adminId = randomUUID();

  const hoursIds = Array.from({ length: 3 }, () => randomUUID());

  const blockedIds = Array.from({ length: 3 }, () => randomUUID());

  const appointmentIds = Array.from({ length: 4 }, () => randomUUID());

  const customerEmail = `availability-customer-${testId}@example.com`;

  const adminEmail = `availability-admin-${testId}@example.com`;

  const password = "A secure availability test passphrase";

  const today = getClinicDate();

  const date = addCalendarDays(today, 1);

  const weekday = getWeekday(date);

  let server: Server | undefined;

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

    // Insert appointment fixtures before the
    // appointment creation module is implemented.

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

    // 9. Authentication is required.

    const anonymous = await request(baseUrl, availabilityPath());

    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.data.error?.code, "UNAUTHORIZED");

    console.log("PASS: Availability requires authentication.");

    // 10. Full availability calculation.

    const expectedSlots = [
      {
        startsAt: utc(date, "08:00").toISOString(),
        endsAt: utc(date, "09:00").toISOString(),
      },
      {
        startsAt: utc(date, "10:00").toISOString(),
        endsAt: utc(date, "11:00").toISOString(),
      },
    ];

    for (const client of [customer, admin]) {
      const response = await request(baseUrl, availabilityPath(), client);

      assert.equal(response.status, 200);

      assert.equal(response.headers.get("cache-control"), "no-store");

      assert.deepEqual(response.data, {
        serviceId,
        date,
        timezone: schedulingConfig.timezone,
        durationMinutes: 60,
        slotIntervalMinutes: 15,
        slots: expectedSlots,
      });
    }

    console.log(
      "PASS: Customer and administrator receive correct availability.",
    );

    // 11. Invalid query parameters.

    const invalidPaths = [
      "/api/availability",
      availabilityPath(date, "invalid-id"),
      availabilityPath("2030-02-30"),
      availabilityPath("invalid-date"),
      `${availabilityPath()}&unexpected=true`,
    ];

    for (const path of invalidPaths) {
      const invalid = await request(baseUrl, path, customer);

      assert.equal(invalid.status, 400);

      assert.equal(invalid.data.error?.code, "VALIDATION_ERROR");
    }

    console.log("PASS: Invalid availability query parameters rejected.");

    // 12. Booking horizon.

    const outsideDates = [
      addCalendarDays(today, -1),
      addCalendarDays(today, schedulingConfig.bookingHorizonDays + 1),
    ];

    for (const outsideDate of outsideDates) {
      const response = await request(
        baseUrl,
        availabilityPath(outsideDate),
        customer,
      );

      assert.equal(response.status, 400);

      assert.ok(
        response.data.error?.details?.some(
          (detail) =>
            detail.field === "date" &&
            detail.code === "DATE_OUTSIDE_BOOKING_WINDOW",
        ),
      );
    }

    const latestDate = addCalendarDays(
      today,
      schedulingConfig.bookingHorizonDays,
    );

    const latest = await request(
      baseUrl,
      availabilityPath(latestDate),
      customer,
    );

    assert.equal(latest.status, 200);

    console.log("PASS: Booking horizon enforced.");

    // 13. Closed day.

    const closed = await request(
      baseUrl,
      availabilityPath(addCalendarDays(date, 1)),
      customer,
    );

    assert.equal(closed.status, 200);

    assert.deepEqual(closed.data.slots, []);

    console.log("PASS: Closed day returns an empty slot collection.");

    // 14. Missing and inactive services.

    const missing = await request(
      baseUrl,
      availabilityPath(date, randomUUID()),
      customer,
    );

    assert.equal(missing.status, 404);
    assert.equal(missing.data.error?.code, "SERVICE_NOT_FOUND");

    await services.update({ id: serviceId }, { isActive: false });

    const inactive = await request(baseUrl, availabilityPath(), customer);

    assert.equal(inactive.status, 404);
    assert.equal(inactive.data.error?.code, "SERVICE_NOT_FOUND");

    console.log("PASS: Missing and inactive services rejected.");

    // Appointment creation tests.

    const bookingInput = {
      serviceId,
      startsAt: utc(date, "10:00").toISOString(),
    };

    const book = (input: unknown, client: TestClient = customer) =>
      request(baseUrl, "/api/appointments", client, "POST", input);

    // 15. Authorization and CSRF protection.

    const anonymousBooking = await book(bookingInput, {});

    assert.equal(anonymousBooking.status, 403);

    assert.equal(anonymousBooking.data.error?.code, "INVALID_CSRF_TOKEN");

    const anonymousClient: TestClient = {};

    const security = await request(
      baseUrl,
      "/api/security/csrf-token",
      anonymousClient,
    );

    assert.ok(security.data.csrfToken);

    anonymousClient.csrfToken = security.data.csrfToken;

    const unauthenticated = await book(bookingInput, anonymousClient);

    assert.equal(unauthenticated.status, 401);

    const adminBooking = await book(bookingInput, admin);

    assert.equal(adminBooking.status, 403);

    assert.equal(adminBooking.data.error?.code, "FORBIDDEN");

    const missingCsrf = await book(bookingInput, { cookie: customer.cookie });

    assert.equal(missingCsrf.status, 403);

    assert.equal(missingCsrf.data.error?.code, "INVALID_CSRF_TOKEN");

    console.log(
      "PASS: Appointment authorization and CSRF protection enforced.",
    );

    // 16. Invalid input and property injection.

    const invalidBookings = [
      {},
      {
        ...bookingInput,
        serviceId: "invalid-id",
      },
      {
        ...bookingInput,
        startsAt: "invalid-date",
      },
      {
        ...bookingInput,
        startsAt: `${date}T10:00:00`,
      },
      {
        ...bookingInput,
        customerId: randomUUID(),
      },
      {
        ...bookingInput,
        priceSnapshot: "0.00",
      },
      {
        ...bookingInput,
        durationSnapshot: 1,
      },
      {
        ...bookingInput,
        endsAt: utc(date, "10:01").toISOString(),
      },
      {
        ...bookingInput,
        status: AppointmentStatus.CONFIRMED,
      },
    ];

    for (const input of invalidBookings) {
      const response = await book(input);

      assert.equal(response.status, 400);

      assert.equal(response.data.error?.code, "VALIDATION_ERROR");
    }

    console.log(
      "PASS: Invalid appointment data and property injection rejected.",
    );

    // 17. Inactive and missing services.

    const inactiveBooking = await book(bookingInput);

    assert.equal(inactiveBooking.status, 404);

    assert.equal(inactiveBooking.data.error?.code, "SERVICE_NOT_FOUND");

    const missingServiceBooking = await book({
      ...bookingInput,
      serviceId: randomUUID(),
    });

    assert.equal(missingServiceBooking.status, 404);

    assert.equal(missingServiceBooking.data.error?.code, "SERVICE_NOT_FOUND");

    await services.update({ id: serviceId }, { isActive: true });

    console.log(
      "PASS: Appointment creation rejects inactive and missing services.",
    );

    // 18. Invalid and unavailable time slots.

    const outsideWindow = [
      utc(addCalendarDays(today, -1), "10:00"),
      utc(
        addCalendarDays(today, schedulingConfig.bookingHorizonDays + 1),
        "10:00",
      ),
    ];

    for (const startsAt of outsideWindow) {
      const response = await book({
        serviceId,
        startsAt: startsAt.toISOString(),
      });

      assert.equal(response.status, 400);

      assert.ok(
        response.data.error?.details?.some(
          (detail) =>
            detail.field === "startsAt" &&
            detail.code === "DATE_OUTSIDE_BOOKING_WINDOW",
        ),
      );
    }

    for (const time of [
      "07:00",
      "08:07",
      "08:15",
      "09:00",
      "11:00",
      "12:00",
      "13:30",
      "15:00",
    ]) {
      const response = await book({
        serviceId,
        startsAt: utc(date, time).toISOString(),
      });

      assert.equal(response.status, 409, `Expected rejection for ${time}.`);

      assert.equal(response.data.error?.code, "APPOINTMENT_CONFLICT");
    }

    console.log(
      "PASS: Past, out-of-window, and unavailable appointment slots rejected.",
    );

    // 19. Availability changes are respected.

    const blockedPath = `/api/admin/blocked-periods/${blockedIds[2]}`;

    const activatedBlock = await request(baseUrl, blockedPath, admin, "PATCH", {
      isActive: true,
    });

    assert.equal(activatedBlock.status, 200);

    const blockedBooking = await book({
      serviceId,
      startsAt: utc(date, "08:00").toISOString(),
    });

    assert.equal(blockedBooking.status, 409);

    assert.equal(blockedBooking.data.error?.code, "APPOINTMENT_CONFLICT");

    const deactivatedBlock = await request(
      baseUrl,
      blockedPath,
      admin,
      "PATCH",
      { isActive: false },
    );

    assert.equal(deactivatedBlock.status, 200);

    console.log("PASS: Appointment creation respects updated blocked periods.");

    // 20. Concurrent appointment creation.

    const secondCustomerSession = await login(baseUrl, customerEmail, password);

    const bookingResults = await Promise.all([
      book(bookingInput, customer),
      book(bookingInput, secondCustomerSession),
    ]);

    assert.deepEqual(
      bookingResults.map((result) => result.status).sort((a, b) => a - b),
      [201, 409],
    );

    const successfulBooking = bookingResults.find(
      (result) => result.status === 201,
    );

    const rejectedBooking = bookingResults.find(
      (result) => result.status === 409,
    );

    assert.equal(rejectedBooking?.data.error?.code, "APPOINTMENT_CONFLICT");

    assert.equal(successfulBooking?.headers.get("cache-control"), "no-store");

    const appointment = successfulBooking?.data.appointment;

    assert.ok(appointment);

    assert.equal(appointment.customerId, customerId);
    assert.equal(appointment.serviceId, serviceId);

    assert.equal(appointment.status, AppointmentStatus.PENDING);

    assert.equal(appointment.startsAt, bookingInput.startsAt);

    assert.equal(appointment.endsAt, utc(date, "11:00").toISOString());

    assert.equal(appointment.priceSnapshot, "120.00");

    assert.equal(appointment.durationSnapshot, 60);

    const persistedBookings = await AppDataSource.query(
      `
    SELECT
      id,
      customer_id AS "customerId",
      service_id AS "serviceId",
      status
    FROM appointments
    WHERE customer_id = $1
      AND service_id = $2
  `,
      [customerId, serviceId],
    );

    assert.equal(persistedBookings.length, 1);

    assert.deepEqual(persistedBookings[0], {
      id: appointment.id,
      customerId,
      serviceId,
      status: AppointmentStatus.PENDING,
    });

    console.log("PASS: Concurrent bookings produce one valid appointment.");

    // 21. Booking consumes availability.

    const updatedAvailability = await request(
      baseUrl,
      availabilityPath(),
      customer,
    );

    assert.equal(updatedAvailability.status, 200);

    assert.deepEqual(updatedAvailability.data.slots, [
      {
        startsAt: utc(date, "08:00").toISOString(),
        endsAt: utc(date, "09:00").toISOString(),
      },
    ]);

    const conflictingServiceBooking = await book({
      serviceId: otherServiceId,
      startsAt: bookingInput.startsAt,
    });

    assert.equal(conflictingServiceBooking.status, 409);

    console.log("PASS: New appointments consume availability across services.");

    // 22. Historical snapshot preservation.

    const serviceUpdate = await request(
      baseUrl,
      `/api/admin/services/${serviceId}`,
      admin,
      "PATCH",
      {
        price: "150.00",
        durationMinutes: 90,
      },
    );

    assert.equal(serviceUpdate.status, 200);

    const updatedService = await services.findOneByOrFail({
      id: serviceId,
    });

    assert.equal(updatedService.price, "150.00");

    assert.equal(updatedService.durationMinutes, 90);

    const snapshots = await AppDataSource.query(
      `
    SELECT
      price_snapshot AS "priceSnapshot",
      duration_snapshot AS "durationSnapshot",
      starts_at AS "startsAt",
      ends_at AS "endsAt"
    FROM appointments
    WHERE id = $1
  `,
      [appointment.id],
    );

    assert.equal(snapshots.length, 1);

    assert.equal(snapshots[0].priceSnapshot, "120.00");

    assert.equal(snapshots[0].durationSnapshot, 60);

    assert.equal(snapshots[0].startsAt.toISOString(), appointment.startsAt);

    assert.equal(snapshots[0].endsAt.toISOString(), appointment.endsAt);

    console.log(
      "PASS: Existing appointment snapshots preserved after service updates.",
    );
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
        if (AppDataSource.isInitialized) {
          await AppDataSource.query(
            `
              DELETE FROM appointments
              WHERE customer_id = $1
                AND service_id = ANY($2::uuid[])
            `,
            [customerId, [serviceId, otherServiceId]],
          );

          await AppDataSource.getRepository(Appointment).delete(appointmentIds);

          await AppDataSource.getRepository(BlockedPeriod).delete(blockedIds);

          await AppDataSource.getRepository(BusinessHour).delete(hoursIds);

          await AppDataSource.getRepository(Service).delete([
            serviceId,
            otherServiceId,
          ]);

          if (sessionIds.size > 0) {
            await AppDataSource.query(
              `
                DELETE FROM sessions
                WHERE sid = ANY($1::varchar[])
              `,
              [[...sessionIds]],
            );
          }

          await AppDataSource.getRepository(UserAccount).delete([
            customerId,
            adminId,
          ]);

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
    !["localhost", "127.0.0.1", "::1"].includes(env.database.host)
  ) {
    throw new Error(
      "Availability tests require a local non-production database.",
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
