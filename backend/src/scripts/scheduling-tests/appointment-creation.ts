import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AppDataSource } from "../../config/data-source.js";
import { schedulingConfig } from "../../config/scheduling.js";
import { AppointmentStatus } from "../../enums/appointment-status.enum.js";
import { addCalendarDays } from "../../utils/clinic-time.js";
import { request, login, utc } from "./helpers.js";
import type { TestClient, AppointmentTestData, SchedulingContext } from "./helpers.js";


export async function checkAppointmentCreation({ baseUrl, customer, admin, date, today, serviceId, otherServiceId, customerId, customerEmail, password, blockedIds, services, availabilityPath }: SchedulingContext): Promise<{ appointment: AppointmentTestData; secondCustomerSession: TestClient }> {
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

  const limitRace = await Promise.all([
    book({serviceId, startsAt: utc(date, "08:00").toISOString()}, customer),
    book(bookingInput, secondCustomerSession),
  ]);
  assert.deepEqual(limitRace.map(result => result.status).sort(), [201, 409]);
  assert.equal(limitRace.find(result => result.status === 409)?.data.error?.code, "APPOINTMENT_LIMIT_REACHED");
  const temporary = limitRace.find(result => result.status === 201)?.data.appointment;
  assert.ok(temporary);
  const cancelled = await request(baseUrl, `/api/appointments/${temporary.id}/cancel`, customer, "PATCH", {});
  assert.equal(cancelled.status, 200);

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

  // The second booking succeeded with the cancelled fixture still in the database.
  await AppDataSource.query("DELETE FROM appointments WHERE id = $1", [temporary.id]);
  console.log("PASS: Concurrent distinct slots respect the customer limit; cancellation releases capacity.");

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
  return { appointment, secondCustomerSession };
}
