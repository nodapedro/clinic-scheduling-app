import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { AppDataSource } from "../../config/data-source.js";
import { acquireSchedulingLock } from "../../utils/scheduling-lock.js";
import { AppointmentStatus } from "../../enums/appointment-status.enum.js";
import { request, utc } from "./helpers.js";
import type { SchedulingContext } from "./helpers.js";

type HttpResult = Awaited<ReturnType<typeof request>>;

// Hold the shared lock while both HTTP operations start. Observe actual
// PostgreSQL waiters rather than assuming that a sleep proves contention.
async function raceWithSchedulingLock(
  first: () => Promise<HttpResult>,
  second: () => Promise<HttpResult>,
): Promise<[HttpResult, HttpResult]> {
  const runner = AppDataSource.createQueryRunner();
  let pending: Promise<PromiseSettledResult<HttpResult>[]> | undefined;
  try {
    await runner.connect();
    await runner.startTransaction();
    await acquireSchedulingLock(runner.manager);
    pending = Promise.allSettled([first(), second()]);
    const deadline = Date.now() + 5000;
    let waiters = 0;
    do {
      const rows = await runner.query(`
        SELECT COUNT(*)::int AS count
        FROM pg_locks
        WHERE locktype = 'advisory'
          AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
          AND classid = 7307 AND objid = 2 AND objsubid = 2
          AND NOT granted
      `);
      waiters = rows[0].count;
      if (waiters >= 2) break;
      await delay(25);
    } while (Date.now() < deadline);
    assert.ok(waiters >= 2, "Both HTTP operations must wait on the scheduling lock.");
  } finally {
    try {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
    } finally {
      try {
        await runner.release();
      } finally {
        // Drain in-flight requests even if the lock assertion fails.
        if (pending) await pending;
      }
    }
  }
  assert.ok(pending);
  const [a, b] = await pending;
  if (a.status === "rejected") throw a.reason;
  if (b.status === "rejected") throw b.reason;
  return [a.value, b.value];
}

export async function checkSchedulingConcurrency({
  baseUrl, customer, admin, date, otherServiceId, blockedIds, hoursIds,
}: SchedulingContext): Promise<void> {
  const startsAt = utc(date, "08:00").toISOString();
  const book = () => request(baseUrl, "/api/appointments", customer, "POST", {
    serviceId: otherServiceId, startsAt,
  });
  const patch = (path: string, body: unknown) => request(baseUrl, path, admin, "PATCH", body);
  const cancel = async (booking: HttpResult) => {
    assert.ok(booking.data.appointment);
    const result = await request(baseUrl, `/api/appointments/${booking.data.appointment.id}/cancel`, customer, "PATCH", {});
    assert.equal(result.status, 200);
    assert.equal(result.data.appointment?.status, AppointmentStatus.CANCELLED);
  };
  const verifyUnavailable = (booking: HttpResult) => {
    assert.equal(booking.status, 409);
    assert.equal(booking.data.error?.code, "APPOINTMENT_CONFLICT");
  };
  const verifyRace = async (booking: HttpResult) => {
    if (booking.status === 201) {
      assert.equal(booking.data.appointment?.startsAt, startsAt);
      assert.equal(booking.data.appointment?.endsAt, utc(date, "09:00").toISOString());
      // The reservation won the race. The later admin change must not cancel it.
      assert.ok(booking.data.appointment);
      const current = await request(baseUrl, `/api/admin/appointments/${booking.data.appointment.id}`, admin);
      assert.equal(current.status, 200);
      assert.equal(current.data.appointment?.status, AppointmentStatus.PENDING);
      await cancel(booking);
    } else {
      verifyUnavailable(booking);
    }
    // Once the admin mutation is committed, a fresh booking must fail.
    verifyUnavailable(await book());
  };

  const blockPath = `/api/admin/blocked-periods/${blockedIds[2]}`;
  const [blockedBooking, blockUpdate] = await raceWithSchedulingLock(
    book, () => patch(blockPath, { isActive: true }),
  );
  assert.equal(blockUpdate.status, 200);
  await verifyRace(blockedBooking);
  assert.equal((await patch(blockPath, { isActive: false })).status, 200);
  console.log("PASS: Booking and blocked-period mutations share the scheduling lock.");

  const hoursPath = `/api/admin/business-hours/${hoursIds[0]}`;
  const [hoursBooking, hoursUpdate] = await raceWithSchedulingLock(
    book, () => patch(hoursPath, { isActive: false }),
  );
  assert.equal(hoursUpdate.status, 200);
  await verifyRace(hoursBooking);
  assert.equal((await patch(hoursPath, { isActive: true })).status, 200);
  console.log("PASS: Booking and business-hours mutations share the scheduling lock.");

  const servicePath = `/api/admin/services/${otherServiceId}`;
  const [serviceBooking, serviceUpdate] = await raceWithSchedulingLock(
    book, () => patch(servicePath, { price: "180.00", durationMinutes: 90 }),
  );
  assert.equal(serviceUpdate.status, 200);
  assert.equal(serviceBooking.status, 201);
  const appointment = serviceBooking.data.appointment;
  assert.ok(appointment);
  if (appointment.durationSnapshot === 60) {
    assert.equal(appointment.priceSnapshot, "150.00");
    assert.equal(appointment.endsAt, utc(date, "09:00").toISOString());
  } else {
    assert.equal(appointment.durationSnapshot, 90);
    assert.equal(appointment.priceSnapshot, "180.00");
    assert.equal(appointment.endsAt, utc(date, "09:30").toISOString());
  }
  const persisted = await request(baseUrl, `/api/admin/appointments/${appointment.id}`, admin);
  assert.equal(persisted.status, 200);
  assert.equal(persisted.data.appointment?.priceSnapshot, appointment.priceSnapshot);
  assert.equal(persisted.data.appointment?.durationSnapshot, appointment.durationSnapshot);
  await cancel(serviceBooking);
  const subsequent = await book();
  assert.equal(subsequent.status, 201);
  assert.equal(subsequent.data.appointment?.priceSnapshot, "180.00");
  assert.equal(subsequent.data.appointment?.durationSnapshot, 90);
  await cancel(subsequent);
  console.log("PASS: Concurrent service updates preserve internally consistent appointment snapshots.");
}
