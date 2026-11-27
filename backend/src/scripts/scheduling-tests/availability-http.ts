import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { schedulingConfig } from "../../config/scheduling.js";
import { AppDataSource } from "../../config/data-source.js";
import { BusinessHour } from "../../entities/business-hour.entity.js";
import { addCalendarDays, getWeekday } from "../../utils/clinic-time.js";
import { request, utc } from "./helpers.js";
import type { SchedulingContext } from "./helpers.js";


export async function checkAvailabilityHttp({ baseUrl, customer, admin, date, today, serviceId, services, availabilityPath }: SchedulingContext): Promise<void> {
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

  const range = `/api/availability/dates?serviceId=${serviceId}&from=${date}&to=${addCalendarDays(date, 1)}`;
  const dates = await request(baseUrl, range, customer);
  assert.equal(dates.status, 200);
  assert.deepEqual(dates.data.availableDates, [date]);
  assert.equal((await request(baseUrl, range)).status, 401);
  assert.equal((await request(baseUrl, `/api/availability/dates?serviceId=${serviceId}&from=${date}&to=${today}`, customer)).status, 400);
  console.log("PASS: Range availability uses the same slot rules and validates access and bounds.");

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

  const sunday = addCalendarDays(date, (7 - getWeekday(date)) % 7);
  const sundayId = randomUUID();
  const hours = AppDataSource.getRepository(BusinessHour);
  await hours.insert({ id: sundayId, weekday: 0, opensAt: "08:00", closesAt: "18:00", isActive: true });
  try {
    const closedSunday = await request(baseUrl, availabilityPath(sunday), customer);
    assert.equal(closedSunday.status, 200);
    assert.deepEqual(closedSunday.data.slots, []);
    const sundayDates = await request(baseUrl, `/api/availability/dates?serviceId=${serviceId}&from=${sunday}&to=${sunday}`, customer);
    assert.equal(sundayDates.status, 200);
    assert.deepEqual(sundayDates.data.availableDates, []);
    const sundayBooking = await request(baseUrl, "/api/appointments", customer, "POST", {serviceId, startsAt: utc(sunday, "08:00").toISOString()});
    assert.equal(sundayBooking.status, 409);
    assert.equal(sundayBooking.data.error?.code, "APPOINTMENT_CONFLICT");
  } finally { await hours.delete(sundayId); }
  console.log("PASS: Sunday bookings are rejected even when operating hours exist.");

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

}
