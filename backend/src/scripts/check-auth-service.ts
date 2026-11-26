import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { QueryFailedError } from "typeorm";

import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";
import { AppError } from "../errors/app-error.js";
import { authService } from "../services/auth.service.js";
import { verifyPassword } from "../utils/password.js";

function ensureTestEnvironment(): void {
  if (env.isProduction) {
    throw new Error(
      "Authentication tests must not run in production.",
    );
  }

  const localHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
  ]);

  if (!localHosts.has(env.database.host)) {
    throw new Error(
      "Authentication tests require a local database.",
    );
  }
}

function isExpectedAppError(
  error: unknown,
  statusCode: number,
  code: string,
): boolean {
  return (
    error instanceof AppError &&
    error.statusCode === statusCode &&
    error.code === code
  );
}

function isDuplicateEmailError(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const databaseError = error.driverError as {
    code?: string;
    constraint?: string;
  };

  return (
    databaseError.code === "23505" &&
    databaseError.constraint === "UQ_user_accounts_email"
  );
}

async function checkAuthService(): Promise<void> {
  ensureTestEnvironment();

  const testEmail =
    `auth-test-${randomUUID()}@example.com`;

  const registrationInput = {
    fullName: "Authentication Test Customer",
    email: testEmail,
    phone: "43999999999",
    password: "A secure authentication test passphrase",
  };

  let createdUserId: string | undefined;

  try {
    await AppDataSource.initialize();

    const repository =
      AppDataSource.getRepository(UserAccount);

    // Test 1: Register a customer.
    const registeredUser = await authService.register(
      registrationInput,
    );

    createdUserId = registeredUser.id;

    assert.ok(registeredUser.id);

    assert.equal(
      registeredUser.email,
      registrationInput.email,
    );

    assert.equal(
      registeredUser.role,
      UserRole.CUSTOMER,
    );

    console.log(
      "PASS: Customer successfully registered.",
    );

    // Test 2: Verify the public response.
    assert.deepEqual(
      Object.keys(registeredUser).sort(),
      ["id", "fullName", "email", "phone", "role"].sort(),
    );

    console.log(
      "PASS: Registration response excludes sensitive fields.",
    );

    // Test 3: Verify password hashing and account state.
    const persistedUser = await repository
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.id = :id", {
        id: createdUserId,
      })
      .getOneOrFail();

    assert.equal(persistedUser.isActive, true);

    assert.notEqual(
      persistedUser.passwordHash,
      registrationInput.password,
    );

    assert.ok(
      persistedUser.passwordHash.startsWith("$argon2id$"),
    );

    assert.equal(
      await verifyPassword(
        registrationInput.password,
        persistedUser.passwordHash,
      ),
      true,
    );

    console.log(
      "PASS: Password securely hashed and persisted.",
    );

    // Test 4: Reject duplicate email.
    await assert.rejects(
      () => authService.register(registrationInput),
      isDuplicateEmailError,
    );

    console.log(
      "PASS: Duplicate email rejected by PostgreSQL.",
    );

    // Test 5: Authenticate with valid credentials.
    const authenticatedUser =
      await authService.authenticate({
        email: registrationInput.email,
        password: registrationInput.password,
      });

    assert.deepEqual(
      authenticatedUser,
      registeredUser,
    );

    console.log(
      "PASS: Valid credentials accepted.",
    );

    // Test 6: Reject an incorrect password.
    await assert.rejects(
      () =>
        authService.authenticate({
          email: registrationInput.email,
          password: "Incorrect password",
        }),
      (error: unknown) =>
        isExpectedAppError(
          error,
          401,
          "INVALID_CREDENTIALS",
        ),
    );

    console.log(
      "PASS: Incorrect password rejected.",
    );

    // Test 7: Reject an unknown email.
    await assert.rejects(
      () =>
        authService.authenticate({
          email: `missing-${randomUUID()}@example.com`,
          password: registrationInput.password,
        }),
      (error: unknown) =>
        isExpectedAppError(
          error,
          401,
          "INVALID_CREDENTIALS",
        ),
    );

    console.log(
      "PASS: Unknown email rejected.",
    );

    // Test 8: Retrieve an active authenticated user.
    const currentUser =
      await authService.getAuthenticatedUser(
        createdUserId,
      );

    assert.deepEqual(
      currentUser,
      registeredUser,
    );

    console.log(
      "PASS: Authenticated user retrieved.",
    );

    // Test 9: Reject authentication for an inactive account.
    await repository.update(
      { id: createdUserId },
      { isActive: false },
    );

    await assert.rejects(
      () =>
        authService.authenticate({
          email: registrationInput.email,
          password: registrationInput.password,
        }),
      (error: unknown) =>
        isExpectedAppError(
          error,
          401,
          "INVALID_CREDENTIALS",
        ),
    );

    console.log(
      "PASS: Inactive account cannot authenticate.",
    );

    // Test 10: Reject inactive authenticated users.
    await assert.rejects(
      () =>
        authService.getAuthenticatedUser(
          registeredUser.id,
        ),
      (error: unknown) =>
        isExpectedAppError(
          error,
          401,
          "UNAUTHORIZED",
        ),
    );

    console.log(
      "PASS: Inactive authenticated user rejected.",
    );

    // Test 11: Reject nonexistent authenticated users.
    await assert.rejects(
      () =>
        authService.getAuthenticatedUser(
          randomUUID(),
        ),
      (error: unknown) =>
        isExpectedAppError(
          error,
          401,
          "UNAUTHORIZED",
        ),
    );

    console.log(
      "PASS: Nonexistent authenticated user rejected.",
    );
  } finally {
    if (AppDataSource.isInitialized) {
      try {
        const repository =
          AppDataSource.getRepository(UserAccount);

        if (createdUserId) {
          await repository.delete({
            id: createdUserId,
            email: testEmail,
          });

          const remainingUser =
            await repository.findOneBy({
              id: createdUserId,
            });

          assert.equal(remainingUser, null);

          console.log(
            "PASS: Authentication test account removed.",
          );
        }
      } finally {
        await AppDataSource.destroy();
      }
    }
  }

  console.log(
    "All authentication service tests passed.",
  );
}

checkAuthService().catch((error: unknown) => {
  console.error("Authentication service tests failed.");

  if (error instanceof Error) {
    console.error("Error type:", error.name);
  }

  process.exitCode = 1;
});