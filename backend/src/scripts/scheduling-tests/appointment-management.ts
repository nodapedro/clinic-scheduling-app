import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AppDataSource } from "../../config/data-source.js";
import { AppointmentStatus } from "../../enums/appointment-status.enum.js";
import { groupedAppointmentPageWindow } from "../../utils/appointment-page-window.js";
import { addCalendarDays } from "../../utils/clinic-time.js";
import { request, login, utc } from "./helpers.js";
import type { TestClient, AppointmentTestData, SchedulingContext } from "./helpers.js";


export async function checkAppointmentManagement({ baseUrl, customer, admin, date, today, otherServiceId, customerId, otherCustomerId, otherCustomerEmail, password, appointmentIds, availabilityPath }: SchedulingContext, appointment: AppointmentTestData, secondCustomerSession: TestClient) {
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

  // The booking at 10:00 was created after the existing 11:00 fixture.
  // Customer order must follow the scheduled start, not insertion time.
  const expectedCustomerOrder = [appointmentIds[0], appointment.id, appointmentIds[1], appointmentIds[3]];
  assert.deepEqual(ownList.data.appointments.map(item => item.id), expectedCustomerOrder);
  const customerFirst = await request(baseUrl, `${customerAppointmentsPath}?page=1&limit=2`, customer);
  const customerSecond = await request(baseUrl, `${customerAppointmentsPath}?page=2&limit=2`, customer);
  assert.equal(customerFirst.status, 200);
  assert.equal(customerSecond.status, 200);
  assert.deepEqual(customerFirst.data.appointments?.map(item => item.id), expectedCustomerOrder.slice(0, 2));
  assert.deepEqual(customerSecond.data.appointments?.map(item => item.id), expectedCustomerOrder.slice(2));
  assert.equal(customerFirst.data.pagination?.total, 4);
  assert.equal(customerSecond.data.pagination?.totalPages, 2);
  console.log("PASS: Customer active-first start-time ordering is applied before pagination.");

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

  // Grouped desktop pagination reserves historical rows independently of active cards.
  for (const [path, client, expected, columns] of [
    [customerAppointmentsPath, customer, ownList.data.appointments, 2],
    [adminAppointmentsPath, admin, adminList.data.appointments, 1],
  ] as const) {
    assert.ok(expected);
    const first = await request(baseUrl, `${path}?groupedColumns=${columns}&page=1`, client);
    const second = await request(baseUrl, `${path}?groupedColumns=${columns}&page=2`, client);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(first.data.pagination?.totalPages, 2);
    assert.equal(second.data.pagination?.total, expected.length);
    assert.equal(first.data.appointments?.length, 2);
    assert.deepEqual([...first.data.appointments!, ...second.data.appointments!].map(item => item.id), expected.map(item => item.id));
    const beyond = await request(baseUrl, `${path}?groupedColumns=${columns}&page=3`, client);
    assert.equal(beyond.status, 200);
    assert.deepEqual(beyond.data.appointments, []);
  }
  // Dense synthetic counts verify the mixed-page row budget and all offsets.
  for (const role of ['customer', 'admin'] as const) {
    for (const columns of [1, 2, 3, 4]) {
      for (const active of [0, 1, columns, columns + 1, 40]) {
        for (const history of [0, 1, 8, 49]) {
          const first = groupedAppointmentPageWindow(1, active, history, columns, role);
          let nextOffset = 0;
          for (let page = 1; page <= first.totalPages; page++) {
            const window = groupedAppointmentPageWindow(page, active, history, columns, role);
            assert.equal(window.offset, nextOffset);
            const actual = Math.min(window.limit, active + history - window.offset);
            assert.ok(actual > 0);
            if (window.offset < active && window.offset + actual > active) {
              assert.equal(window.offset + actual - active, Math.min(history, columns * (role === 'customer' ? 2 : 3)));
            }
            nextOffset += actual;
          }
          assert.equal(nextOffset, active + history);
        }
      }
    }
  }
  console.log("PASS: Grouped desktop pagination preserves complete history rows and stable offsets.");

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

  const search = await request(baseUrl, `${adminAppointmentsPath}?date=${date}&status=PENDING&search=${encodeURIComponent("AVAILÁBILITY TEST CUSTOMER")}&sort=priority&limit=1`, admin);
  assert.equal(search.status, 200);
  assert.equal(search.data.pagination?.total, 2);
  assert.equal(search.data.appointments?.[0].id, appointment.id);
  const telephone = await request(baseUrl, `${adminAppointmentsPath}?search=${encodeURIComponent("(43) 99999-9999")}`, admin);
  assert.equal(telephone.status, 200);
  assert.equal(telephone.data.pagination?.total, 4);
  const byService = await request(baseUrl, `${adminAppointmentsPath}?search=${encodeURIComponent(listedAppointment.serviceName ?? "")}`, admin);
  assert.equal(byService.status, 200);
  assert.ok(byService.data.appointments?.some(item => item.id === appointment.id));
  const literalWildcard = await request(baseUrl, `${adminAppointmentsPath}?search=%25`, admin);
  assert.equal(literalWildcard.status, 200);
  assert.equal(literalWildcard.data.pagination?.total, 0);
  const calendarPath = `${adminAppointmentsPath}/calendar?from=${date}&to=${date}`;
  const calendar = await request(baseUrl, calendarPath, admin);
  assert.equal(calendar.status, 200);
  assert.deepEqual(calendar.data.days, [{ date, count: 5 }]);
  assert.equal((await request(baseUrl, calendarPath, customer)).status, 403);
  assert.equal((await request(baseUrl, `${customerAppointmentsPath}?search=test`, customer)).status, 400);
  console.log("PASS: Admin search, operational sorting, pagination and date counts are server-side and role-scoped.");

  // 27. Invalid management requests.

  for (const query of [
    "page=0",
    "page=-1",
    "page=1.5",
    "limit=101",
    "limit=0",
    "groupedColumns=0",
    "groupedColumns=5",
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
  return { otherCustomer, foreignAppointmentId, pastDate, customerAppointmentsPath, adminDetailsPath, cancelOwn, expectError };
}
