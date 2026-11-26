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

import { appointmentService } from "../services/appointment.service.js";
import { AppError } from "../errors/app-error.js";
import type { PublicUser } from "../types/auth.types.js";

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

interface AppointmentTestData {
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
  serviceName?: string;
  customerName?: string;
  customerPhone?: string;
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
  appointment?: AppointmentTestData;

  appointments?: AppointmentTestData[];

  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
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
  const otherCustomerId = randomUUID();

  const hoursIds = Array.from({ length: 3 }, () => randomUUID());

  const blockedIds = Array.from({ length: 3 }, () => randomUUID());

  const appointmentIds = Array.from({ length: 4 }, () => randomUUID());

  const customerEmail = `availability-customer-${testId}@example.com`;

  const adminEmail = `availability-admin-${testId}@example.com`;

  const otherCustomerEmail = `availability-other-customer-${testId}@example.com`;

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

    // Appointment management tests.

    const customerAppointmentsPath = "/api/appointments";

    const adminAppointmentsPath = "/api/admin/appointments";

    const otherCustomer = await login(baseUrl, otherCustomerEmail, password);

    const customerDetailsPath = (id: string) =>
      `${customerAppointmentsPath}/${id}`;

    const adminDetailsPath = (id: string) => `${adminAppointmentsPath}/${id}`;

    const cancelOwn = (
      id: string,
      client: TestClient = customer,
      body: unknown = {},
    ) =>
      request(
        baseUrl,
        `${customerDetailsPath(id)}/cancel`,
        client,
        "PATCH",
        body,
      );

    const changeStatus = (
      id: string,
      status: AppointmentStatus,
      client: TestClient = admin,
    ) =>
      request(baseUrl, `${adminDetailsPath(id)}/status`, client, "PATCH", {
        status,
      });

    const expectError = (
      result: Awaited<ReturnType<typeof request>>,
      status: number,
      code: string,
    ): void => {
      assert.equal(
        result.status,
        status,
        `Expected HTTP ${status}, received ${result.status}.`,
      );

      assert.equal(result.data.error?.code, code);
    };

    // Transfer an existing cancelled fixture to the
    // second customer for ownership testing.

    const foreignAppointmentId = appointmentIds[2];

    await AppDataSource.query(
      `
    UPDATE appointments
    SET customer_id = $1
    WHERE id = $2
  `,
      [otherCustomerId, foreignAppointmentId],
    );

    // 23. Appointment management authorization.

    expectError(
      await request(baseUrl, customerAppointmentsPath),
      401,
      "UNAUTHORIZED",
    );

    expectError(
      await request(baseUrl, adminAppointmentsPath, customer),
      403,
      "FORBIDDEN",
    );

    expectError(
      await request(baseUrl, customerAppointmentsPath, admin),
      403,
      "FORBIDDEN",
    );

    expectError(
      await changeStatus(appointment.id, AppointmentStatus.CONFIRMED, customer),
      403,
      "FORBIDDEN",
    );

    console.log("PASS: Appointment management authorization enforced.");

    // 24. Customer listing and ownership.

    const ownList = await request(baseUrl, customerAppointmentsPath, customer);

    assert.equal(ownList.status, 200);

    assert.equal(ownList.headers.get("cache-control"), "no-store");

    assert.ok(ownList.data.appointments);

    assert.equal(ownList.data.appointments.length, 4);

    assert.ok(
      ownList.data.appointments.every((item) => item.customerId === customerId),
    );

    assert.equal(ownList.data.pagination?.total, 4);

    const otherList = await request(
      baseUrl,
      customerAppointmentsPath,
      otherCustomer,
    );

    assert.equal(otherList.status, 200);

    assert.equal(otherList.data.appointments?.length, 1);

    assert.equal(otherList.data.appointments?.[0].id, foreignAppointmentId);

    console.log(
      "PASS: Customer appointment listings enforce resource ownership.",
    );

    // 25. Administrative listing and privacy.

    const adminList = await request(baseUrl, adminAppointmentsPath, admin);

    assert.equal(adminList.status, 200);

    assert.equal(adminList.data.pagination?.total, 5);

    assert.ok(
      adminList.data.appointments?.some(
        (item) => item.customerId === otherCustomerId,
      ),
    );

    const listedAppointment = adminList.data.appointments?.find(
      (item) => item.id === appointment.id,
    );

    assert.ok(listedAppointment);

    assert.equal(listedAppointment.customerName, "Availability Test Customer");

    assert.equal(listedAppointment.customerPhone, "43999999999");

    assert.ok(listedAppointment.serviceName);

    assert.deepEqual(
      Object.keys(listedAppointment).sort(),
      [
        "id",
        "customerId",
        "serviceId",
        "startsAt",
        "endsAt",
        "status",
        "priceSnapshot",
        "durationSnapshot",
        "createdAt",
        "updatedAt",
        "serviceName",
        "customerName",
        "customerPhone",
      ].sort(),
    );

    console.log(
      "PASS: Administrator can list appointments without sensitive account fields.",
    );

    // 26. Filtering and pagination.

    const filtered = await request(
      baseUrl,
      `${adminAppointmentsPath}?date=${date}&status=PENDING`,
      admin,
    );

    assert.equal(filtered.status, 200);

    assert.equal(filtered.data.pagination?.total, 2);

    assert.ok(
      filtered.data.appointments?.every(
        (item) => item.status === AppointmentStatus.PENDING,
      ),
    );

    const firstPage = await request(
      baseUrl,
      `${adminAppointmentsPath}?page=1&limit=2`,
      admin,
    );

    const secondPage = await request(
      baseUrl,
      `${adminAppointmentsPath}?page=2&limit=2`,
      admin,
    );

    assert.equal(firstPage.status, 200);
    assert.equal(secondPage.status, 200);

    assert.deepEqual(firstPage.data.pagination, {
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
    });

    assert.equal(firstPage.data.appointments?.length, 2);

    assert.equal(secondPage.data.appointments?.length, 2);

    const firstPageIds = new Set(
      firstPage.data.appointments?.map((item) => item.id),
    );

    assert.ok(
      secondPage.data.appointments?.every((item) => !firstPageIds.has(item.id)),
    );

    const emptyPage = await request(
      baseUrl,
      `${adminAppointmentsPath}?page=4&limit=2`,
      admin,
    );

    assert.equal(emptyPage.status, 200);

    assert.deepEqual(emptyPage.data.appointments, []);

    console.log("PASS: Appointment filtering and pagination work correctly.");

    // 27. Invalid management requests.

    for (const query of [
      "page=0",
      "page=-1",
      "page=1.5",
      "limit=101",
      "limit=0",
      "status=UNKNOWN",
      "date=invalid-date",
      "date=2030-02-30",
      "customerId=" + otherCustomerId,
    ]) {
      expectError(
        await request(
          baseUrl,
          `${customerAppointmentsPath}?${query}`,
          customer,
        ),
        400,
        "VALIDATION_ERROR",
      );
    }

    expectError(
      await request(
        baseUrl,
        `${customerAppointmentsPath}/invalid-id`,
        customer,
      ),
      400,
      "VALIDATION_ERROR",
    );

    expectError(
      await changeStatus(appointment.id, AppointmentStatus.PENDING),
      400,
      "VALIDATION_ERROR",
    );

    expectError(
      await cancelOwn(appointment.id, customer, {
        status: AppointmentStatus.COMPLETED,
      }),
      400,
      "VALIDATION_ERROR",
    );

    console.log("PASS: Invalid appointment management requests rejected.");

    // 28. Appointment detail ownership.

    const ownDetails = await request(
      baseUrl,
      customerDetailsPath(appointment.id),
      customer,
    );

    assert.equal(ownDetails.status, 200);

    assert.equal(ownDetails.data.appointment?.customerId, customerId);

    expectError(
      await request(
        baseUrl,
        customerDetailsPath(foreignAppointmentId),
        customer,
      ),
      404,
      "APPOINTMENT_NOT_FOUND",
    );

    expectError(
      await request(
        baseUrl,
        customerDetailsPath(appointment.id),
        otherCustomer,
      ),
      404,
      "APPOINTMENT_NOT_FOUND",
    );

    expectError(
      await request(baseUrl, adminDetailsPath(randomUUID()), admin),
      404,
      "APPOINTMENT_NOT_FOUND",
    );

    const adminForeignDetails = await request(
      baseUrl,
      adminDetailsPath(foreignAppointmentId),
      admin,
    );

    assert.equal(adminForeignDetails.status, 200);

    assert.equal(
      adminForeignDetails.data.appointment?.customerId,
      otherCustomerId,
    );

    console.log("PASS: Appointment details enforce resource ownership.");

    // 29. Unauthorized cancellation and CSRF.

    expectError(
      await cancelOwn(appointment.id, otherCustomer),
      404,
      "APPOINTMENT_NOT_FOUND",
    );

    expectError(
      await cancelOwn(appointment.id, {
        cookie: customer.cookie,
      }),
      403,
      "INVALID_CSRF_TOKEN",
    );

    expectError(await cancelOwn(appointment.id, admin), 403, "FORBIDDEN");

    console.log("PASS: Appointment cancellation enforces ownership and CSRF.");

    // 30. Confirmation and invalid transitions.

    expectError(
      await changeStatus(appointment.id, AppointmentStatus.COMPLETED),
      409,
      "INVALID_APPOINTMENT_STATUS_TRANSITION",
    );

    const confirmed = await changeStatus(
      appointment.id,
      AppointmentStatus.CONFIRMED,
    );

    assert.equal(confirmed.status, 200);

    assert.equal(
      confirmed.data.appointment?.status,
      AppointmentStatus.CONFIRMED,
    );

    expectError(
      await changeStatus(appointment.id, AppointmentStatus.COMPLETED),
      409,
      "APPOINTMENT_NOT_ENDED",
    );

    const repeatedConfirmation = await changeStatus(
      appointment.id,
      AppointmentStatus.CONFIRMED,
    );

    assert.equal(repeatedConfirmation.status, 200);

    assert.equal(
      repeatedConfirmation.data.appointment?.updatedAt,
      confirmed.data.appointment?.updatedAt,
    );

    console.log(
      "PASS: Confirmation and appointment status transitions validated.",
    );

    // 31. Customer cancellation releases availability.

    const cancelled = await cancelOwn(appointment.id);

    assert.equal(cancelled.status, 200);

    assert.equal(
      cancelled.data.appointment?.status,
      AppointmentStatus.CANCELLED,
    );

    assert.equal(cancelled.data.appointment?.priceSnapshot, "120.00");

    assert.equal(cancelled.data.appointment?.durationSnapshot, 60);

    const repeatedCancellation = await cancelOwn(appointment.id);

    assert.equal(repeatedCancellation.status, 200);

    assert.equal(
      repeatedCancellation.data.appointment?.updatedAt,
      cancelled.data.appointment?.updatedAt,
    );

    expectError(
      await changeStatus(appointment.id, AppointmentStatus.CONFIRMED),
      409,
      "INVALID_APPOINTMENT_STATUS_TRANSITION",
    );

    // The other service still has a 60-minute duration.

    const releasedAvailability = await request(
      baseUrl,
      availabilityPath(date, otherServiceId),
      customer,
    );

    assert.equal(releasedAvailability.status, 200);

    assert.deepEqual(releasedAvailability.data.slots, [
      {
        startsAt: utc(date, "08:00").toISOString(),
        endsAt: utc(date, "09:00").toISOString(),
      },
      {
        startsAt: utc(date, "10:00").toISOString(),
        endsAt: utc(date, "11:00").toISOString(),
      },
    ]);

    console.log(
      "PASS: Customer cancellation preserves snapshots and releases availability.",
    );

    // 32. Completion and cancellation time rules.

    // Move the confirmed fixture to a completed time
    // interval in the past.

    const pastDate = addCalendarDays(today, -1);

    await AppDataSource.query(
      `
    UPDATE appointments
    SET starts_at = $1,
        ends_at = $2
    WHERE id = $3
  `,
      [utc(pastDate, "09:00"), utc(pastDate, "10:00"), appointmentIds[0]],
    );

    expectError(
      await cancelOwn(appointmentIds[0]),
      409,
      "APPOINTMENT_CANCELLATION_NOT_ALLOWED",
    );

    const completed = await changeStatus(
      appointmentIds[0],
      AppointmentStatus.COMPLETED,
    );

    assert.equal(completed.status, 200);

    assert.equal(
      completed.data.appointment?.status,
      AppointmentStatus.COMPLETED,
    );

    expectError(
      await changeStatus(appointmentIds[0], AppointmentStatus.CANCELLED),
      409,
      "INVALID_APPOINTMENT_STATUS_TRANSITION",
    );

    console.log(
      "PASS: Completion and customer cancellation time restrictions enforced.",
    );

    // 33. Concurrent appointment status mutations.

    const concurrentStatusResults = await Promise.all([
      changeStatus(appointmentIds[1], AppointmentStatus.CONFIRMED),
      cancelOwn(appointmentIds[1], secondCustomerSession),
    ]);

    const [confirmationResult, cancellationResult] = concurrentStatusResults;

    assert.equal(cancellationResult.status, 200);

    assert.ok([200, 409].includes(confirmationResult.status));

    if (confirmationResult.status === 409) {
      expectError(
        confirmationResult,
        409,
        "INVALID_APPOINTMENT_STATUS_TRANSITION",
      );
    }

    const finalStatus = await request(
      baseUrl,
      adminDetailsPath(appointmentIds[1]),
      admin,
    );

    assert.equal(finalStatus.status, 200);

    assert.equal(
      finalStatus.data.appointment?.status,
      AppointmentStatus.CANCELLED,
    );

    console.log(
      "PASS: Concurrent appointment status mutations preserve a valid lifecycle.",
    );

    // 34. Administrative cancellation of past appointments.

    // Reuse the cancelled fixture belonging to the
    // second customer to simulate an unresolved
    // historical appointment.

    await AppDataSource.query(
      `
    UPDATE appointments
    SET starts_at = $1,
        ends_at = $2,
        status = $3
    WHERE id = $4
  `,
      [
        utc(pastDate, "11:00"),
        utc(pastDate, "12:00"),
        AppointmentStatus.PENDING,
        foreignAppointmentId,
      ],
    );

    expectError(
      await changeStatus(foreignAppointmentId, AppointmentStatus.CONFIRMED),
      409,
      "APPOINTMENT_ALREADY_ENDED",
    );

    const adminCancelled = await changeStatus(
      foreignAppointmentId,
      AppointmentStatus.CANCELLED,
    );

    assert.equal(adminCancelled.status, 200);

    assert.equal(
      adminCancelled.data.appointment?.status,
      AppointmentStatus.CANCELLED,
    );

    expectError(
      await request(baseUrl, adminDetailsPath(appointment.id), admin, "DELETE"),
      404,
      "ROUTE_NOT_FOUND",
    );

    console.log(
      "PASS: Administrator can resolve past appointments without physical deletion.",
    );

    // Resource ownership and authorization tests.
    const customerActor: PublicUser = {
      id: customerId,
      fullName: "Availability Test Customer",
      email: customerEmail,
      phone: "43999999999",
      role: UserRole.CUSTOMER,
    };
    const adminActor: PublicUser = {
      id: adminId,
      fullName: "Availability Test Administrator",
      email: adminEmail,
      phone: "43999999999",
      role: UserRole.ADMIN,
    };
    const defaultListQuery = { page: 1, limit: 20 };
    const directBookingInput = {
      serviceId: otherServiceId,
      startsAt: utc(date, "08:00"),
    };
    const expectServiceError = async (
      operation: () => Promise<unknown>,
      statusCode: number,
      code: string,
    ): Promise<void> => {
      await assert.rejects(operation, (error: unknown) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, statusCode);
        assert.equal(error.code, code);
        return true;
      });
    };

    // 35. Unknown roles are denied by default.
    const invalidActor: PublicUser = {
      ...customerActor,
      role: "UNKNOWN_ROLE" as UserRole,
    };
    await expectServiceError(
      () => appointmentService.list(invalidActor, defaultListQuery),
      403, "FORBIDDEN",
    );
    await expectServiceError(
      () => appointmentService.findById(invalidActor, appointment.id),
      403, "FORBIDDEN",
    );
    await expectServiceError(
      () => appointmentService.create(invalidActor, directBookingInput),
      403, "FORBIDDEN",
    );
    console.log("PASS: Unknown account roles are denied by default.");

    // 36. Service-level role restrictions.
    await expectServiceError(
      () => appointmentService.create(adminActor, directBookingInput),
      403, "FORBIDDEN",
    );
    await expectServiceError(
      () => appointmentService.cancelOwn(adminActor, appointment.id),
      403, "FORBIDDEN",
    );
    await expectServiceError(
      () => appointmentService.updateStatus(customerActor, appointment.id, {
        status: AppointmentStatus.CONFIRMED,
      }),
      403, "FORBIDDEN",
    );
    console.log(
      "PASS: Appointment service enforces role restrictions independently of route middleware.",
    );

    // 37. Stale account permissions.
    const staleAdminActor: PublicUser = { ...customerActor, role: UserRole.ADMIN };
    const staleCustomerActor: PublicUser = { ...adminActor, role: UserRole.CUSTOMER };
    await expectServiceError(
      () => appointmentService.updateStatus(staleAdminActor, appointment.id, {
        status: AppointmentStatus.CANCELLED,
      }),
      403, "FORBIDDEN",
    );
    await expectServiceError(
      () => appointmentService.create(staleCustomerActor, directBookingInput),
      403, "FORBIDDEN",
    );
    console.log("PASS: Stale account permissions are rejected during appointment mutations.");

    // 38. Inactive and nonexistent accounts.
    const accountRepository = AppDataSource.getRepository(UserAccount);
    await accountRepository.update({ id: customerId }, { isActive: false });
    try {
      await expectServiceError(
        () => appointmentService.create(customerActor, directBookingInput),
        401, "UNAUTHORIZED",
      );
      await expectServiceError(
        () => appointmentService.cancelOwn(customerActor, appointment.id),
        401, "UNAUTHORIZED",
      );
    } finally {
      await accountRepository.update({ id: customerId }, { isActive: true });
    }
    const nonexistentActor: PublicUser = { ...customerActor, id: randomUUID() };
    await expectServiceError(
      () => appointmentService.create(nonexistentActor, directBookingInput),
      401, "UNAUTHORIZED",
    );
    console.log("PASS: Inactive and nonexistent accounts cannot mutate appointments.");

    // 39. Combined filters preserve ownership.
    const filteredOwnAppointments = await request(
      baseUrl,
      `${customerAppointmentsPath}?date=${pastDate}&status=CANCELLED&page=1&limit=100`,
      customer,
    );
    assert.equal(filteredOwnAppointments.status, 200);
    assert.deepEqual(filteredOwnAppointments.data.appointments, []);
    assert.equal(filteredOwnAppointments.data.pagination?.total, 0);
    const filteredOtherAppointments = await request(
      baseUrl,
      `${customerAppointmentsPath}?date=${pastDate}&status=CANCELLED&page=1&limit=100`,
      otherCustomer,
    );
    assert.equal(filteredOtherAppointments.status, 200);
    assert.equal(filteredOtherAppointments.data.pagination?.total, 1);
    assert.equal(filteredOtherAppointments.data.appointments?.[0].id, foreignAppointmentId);
    console.log("PASS: Appointment filters and pagination cannot bypass resource ownership.");

    // 40. Foreign active appointments cannot be cancelled.
    await AppDataSource.query(
      `UPDATE appointments
       SET starts_at = $1, ends_at = $2, status = $3
       WHERE id = $4`,
      [utc(date, "08:00"), utc(date, "09:00"), AppointmentStatus.PENDING, foreignAppointmentId],
    );
    const foreignBefore = await request(baseUrl, adminDetailsPath(foreignAppointmentId), admin);
    assert.equal(foreignBefore.status, 200);
    assert.ok(foreignBefore.data.appointment);
    assert.equal(foreignBefore.data.appointment.status, AppointmentStatus.PENDING);
    expectError(await cancelOwn(foreignAppointmentId, customer), 404, "APPOINTMENT_NOT_FOUND");
    await expectServiceError(
      () => appointmentService.cancelOwn(customerActor, foreignAppointmentId),
      404, "APPOINTMENT_NOT_FOUND",
    );
    const foreignAfter = await request(baseUrl, adminDetailsPath(foreignAppointmentId), admin);
    assert.equal(foreignAfter.status, 200);
    assert.deepEqual(foreignAfter.data.appointment, foreignBefore.data.appointment);
    const ownerCancellation = await cancelOwn(foreignAppointmentId, otherCustomer);
    assert.equal(ownerCancellation.status, 200);
    assert.equal(ownerCancellation.data.appointment?.status, AppointmentStatus.CANCELLED);
    console.log("PASS: Foreign active appointments cannot be modified by another customer.");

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
              WHERE customer_id = ANY($1::uuid[])
                AND service_id = ANY($2::uuid[])
            `,
            [[customerId, adminId, otherCustomerId], [serviceId, otherServiceId]],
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
            otherCustomerId,
          ]);

          const remainingTestUsers = await AppDataSource.getRepository(
            UserAccount,
          )
            .createQueryBuilder("user")
            .where("user.id IN (:...ids)", {
              ids: [customerId, adminId, otherCustomerId],
            })
            .getCount();

          assert.equal(remainingTestUsers, 0);

          const remainingTestAppointments =
            await AppDataSource.getRepository(Appointment).count();

          assert.equal(remainingTestAppointments, 0);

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
