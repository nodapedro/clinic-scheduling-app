import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { AppDataSource } from "../../config/data-source.js";
import { AppointmentStatus } from "../../enums/appointment-status.enum.js";
import { UserRole } from "../../enums/user-role.enum.js";
import { UserAccount } from "../../entities/user-account.entity.js";
import { appointmentService } from "../../services/appointment.service.js";
import { AppError } from "../../errors/app-error.js";
import type { PublicUser } from "../../types/auth.types.js";
import { request, utc } from "./helpers.js";
import type { AppointmentTestData, SchedulingContext } from "./helpers.js";

import type { checkAppointmentManagement } from "./appointment-management.js";
export async function checkResourceOwnership({ baseUrl, customer, admin, date, otherServiceId, customerId, adminId, customerEmail, adminEmail }: SchedulingContext, appointment: AppointmentTestData, { otherCustomer, foreignAppointmentId, pastDate, customerAppointmentsPath, adminDetailsPath, cancelOwn, expectError }: Awaited<ReturnType<typeof checkAppointmentManagement>>): Promise<void> {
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

}
