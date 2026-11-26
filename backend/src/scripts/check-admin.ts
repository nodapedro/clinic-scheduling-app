import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";
import { AppError } from "../errors/app-error.js";
import { adminService } from "../services/admin.service.js";
import { authService } from "../services/auth.service.js";
import { verifyPassword } from "../utils/password.js";

function ensureTestEnvironment(): void {
  if (env.isProduction) {
    throw new Error(
      "Administrator tests must not run in production.",
    );
  }

  const localHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
  ]);

  if (!localHosts.has(env.database.host)) {
    throw new Error(
      "Administrator tests require a local database.",
    );
  }
}

function matchesError(
  error: unknown,
  code: string,
): boolean {
  return (
    error instanceof AppError &&
    error.code === code
  );
}

async function checkAdministrator(): Promise<void> {
  ensureTestEnvironment();

  const testId = randomUUID();

  const customerInput = {
    fullName: "Administrator Test Customer",
    email: `admin-test-customer-${testId}@example.com`,
    phone: "43999999999",
    password: "A secure administrator test passphrase",
  };

  const administratorInput = {
    ...customerInput,
    fullName: "Administrator Test Account",
    email: `admin-test-primary-${testId}@example.com`,
  };

  const concurrentInput = {
    ...administratorInput,
    email: `admin-test-secondary-${testId}@example.com`,
  };

  const testEmails = [
    customerInput.email,
    administratorInput.email,
    concurrentInput.email,
  ];

  try {
    await AppDataSource.initialize();

    const repository =
      AppDataSource.getRepository(UserAccount);

    const existingAdministrator =
      await repository.findOneBy({
        role: UserRole.ADMIN,
      });

    if (existingAdministrator) {
      throw new Error(
        "Administrator tests require a database without an existing administrator.",
      );
    }

    await authService.register(customerInput);

    // Existing customers must not be promoted.
    await assert.rejects(
      () => adminService.createAdministrator(customerInput),
      (error: unknown) =>
        matchesError(error, "EMAIL_ALREADY_EXISTS"),
    );

    const customer = await repository.findOneByOrFail({
      email: customerInput.email,
    });

    assert.equal(customer.role, UserRole.CUSTOMER);

    console.log(
      "PASS: Existing customer cannot be promoted.",
    );

    // Only one concurrent creation attempt may succeed.
    const results = await Promise.allSettled([
      adminService.createAdministrator(administratorInput),
      adminService.createAdministrator(concurrentInput),
    ]);

    assert.equal(
      results.filter(
        (result) => result.status === "fulfilled",
      ).length,
      1,
    );

    const successfulResult = results.find(
      (result) => result.status === "fulfilled",
    );

    const rejectedResult = results.find(
      (result) => result.status === "rejected",
    );

    assert.ok(successfulResult);
    assert.ok(rejectedResult);

    assert.ok(
      matchesError(
        rejectedResult.reason,
        "ADMIN_ALREADY_EXISTS",
      ),
    );

    console.log(
      "PASS: Concurrent administrator creation prevented.",
    );

    const administrator = successfulResult.value;

    assert.equal(
      administrator.role,
      UserRole.ADMIN,
    );

    assert.equal(
      await repository.countBy({
        role: UserRole.ADMIN,
      }),
      1,
    );

    console.log(
      "PASS: Administrator created with correct role.",
    );

    assert.deepEqual(
      Object.keys(administrator).sort(),
      ["id", "fullName", "email", "phone", "role"].sort(),
    );

    console.log(
      "PASS: Administrator response excludes sensitive fields.",
    );

    const persistedAdministrator = await repository
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.id = :id", {
        id: administrator.id,
      })
      .getOneOrFail();

    assert.equal(
      persistedAdministrator.isActive,
      true,
    );

    assert.ok(
      persistedAdministrator.passwordHash.startsWith("$argon2id$"),
    );

    assert.equal(
      await verifyPassword(
        administratorInput.password,
        persistedAdministrator.passwordHash,
      ),
      true,
    );

    console.log(
      "PASS: Administrator password securely persisted.",
    );

    await assert.rejects(
      () => adminService.createAdministrator(administratorInput),
      (error: unknown) =>
        matchesError(error, "ADMIN_ALREADY_EXISTS"),
    );

    console.log(
      "PASS: Duplicate administrator rejected.",
    );

    const authenticatedAdministrator =
      await authService.authenticate({
        email: administrator.email,
        password: administratorInput.password,
      });

    assert.deepEqual(
      authenticatedAdministrator,
      administrator,
    );

    console.log(
      "PASS: Administrator authenticates successfully.",
    );

    await repository.update(
      { id: administrator.id },
      { isActive: false },
    );

    await assert.rejects(
      () =>
        authService.authenticate({
          email: administrator.email,
          password: administratorInput.password,
        }),
      (error: unknown) =>
        matchesError(error, "INVALID_CREDENTIALS"),
    );

    console.log(
      "PASS: Inactive administrator cannot authenticate.",
    );

    await assert.rejects(
      () => adminService.createAdministrator(concurrentInput),
      (error: unknown) =>
        matchesError(error, "ADMIN_ALREADY_EXISTS"),
    );

    console.log(
      "PASS: Inactive administrator prevents duplicate creation.",
    );
  } finally {
    if (AppDataSource.isInitialized) {
      try {
        const repository =
          AppDataSource.getRepository(UserAccount);

        for (const email of testEmails) {
          await repository.delete({ email });

          assert.equal(
            await repository.findOneBy({ email }),
            null,
          );
        }

        console.log(
          "PASS: Administrator test accounts removed.",
        );
      } finally {
        await AppDataSource.destroy();
      }
    }
  }

  console.log(
    "All administrator setup tests passed.",
  );
}

checkAdministrator().catch(
  (error: unknown) => {
    console.error(
      "Administrator setup tests failed.",
    );

    if (error instanceof Error) {
      console.error("Error type:", error.name);

      if (error instanceof assert.AssertionError) {
        console.error(
          "Assertion operator:",
          error.operator,
        );

        console.error(
          error.stack?.split("\n")[1],
        );
      }
    }

    process.exitCode = 1;
  },
);