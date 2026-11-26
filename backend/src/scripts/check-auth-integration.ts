import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { Server } from "node:http";

import express, { Router } from "express";

import { createApp } from "../app.js";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";

import {
  sessionMiddleware,
  closeSessionStore,
} from "../config/session.js";

import {
  sessionExpirationMiddleware,
} from "../middlewares/session-expiration.middleware.js";

import {
  errorHandlerMiddleware,
} from "../middlewares/error-handler.middleware.js";

import {
  requireAuth,
} from "../middlewares/auth.middleware.js";

import {
  requireRole,
} from "../middlewares/role.middleware.js";

import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";

import type { PublicUser } from "../types/auth.types.js";

interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

interface ApiResponseBody {
  user?: PublicUser;
  csrfToken?: string;
  error?: {
    code: string;
    message: string;
  };
}

interface ApiResponse {
  status: number;
  headers: Headers;
  body: ApiResponseBody;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  csrfToken?: string;
}

const createdSessionIds = new Set<string>();

function ensureTestEnvironment(): void {
  if (env.isProduction) {
    throw new Error(
      "Authentication integration tests must not run in production.",
    );
  }

  const localHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
  ]);

  if (!localHosts.has(env.database.host)) {
    throw new Error(
      "Authentication integration tests require a local database.",
    );
  }
}

function createTestApp() {
  const app = express();
  const testRouter = Router();

  testRouter.get(
    "/customer",
    requireAuth,
    requireRole(UserRole.CUSTOMER),
    (_request, response) => {
      response.status(200).json({
        user: response.locals.user,
      });
    },
  );

  testRouter.get(
    "/admin",
    requireAuth,
    requireRole(UserRole.ADMIN),
    (_request, response) => {
      response.status(200).json({
        user: response.locals.user,
      });
    },
  );

  testRouter.get(
    "/shared",
    requireAuth,
    requireRole(
      UserRole.CUSTOMER,
      UserRole.ADMIN,
    ),
    (_request, response) => {
      response.status(200).json({
        user: response.locals.user,
      });
    },
  );

  // Test-only routes are not registered in the real application.
  app.use(
    "/__test",
    sessionMiddleware,
    sessionExpirationMiddleware,
    testRouter,
  );

  app.use(createApp());

  app.use(errorHandlerMiddleware);

  return app;
}

async function startServer(): Promise<{
  server: Server;
  baseUrl: string;
}> {
  const server = createServer(createTestApp());

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);

    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);

      resolve();
    });
  });

  const address = server.address();

  assert.ok(
    address && typeof address !== "string",
    "Test server address is unavailable.",
  );

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

async function stopServer(
  server: Server,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function extractSessionId(
  cookie: string,
): string {
  const separatorIndex = cookie.indexOf("=");

  assert.ok(separatorIndex >= 0);

  const signedValue = decodeURIComponent(
    cookie.slice(separatorIndex + 1),
  );

  assert.ok(
    signedValue.startsWith("s:"),
    "Expected a signed session cookie.",
  );

  const signatureIndex =
    signedValue.lastIndexOf(".");

  assert.ok(signatureIndex > 2);

  return signedValue.slice(
    2,
    signatureIndex,
  );
}

function updateClientCookie(
  client: TestClient,
  headers: Headers,
): void {
  const cookies = headers.getSetCookie();

  for (const setCookie of cookies) {
    if (
      !setCookie.startsWith(
        `${env.session.name}=`,
      )
    ) {
      continue;
    }

    const cookie = setCookie.split(";")[0];

    if (cookie === `${env.session.name}=`) {
      client.cookie = undefined;
      continue;
    }

    client.cookie = cookie;

    createdSessionIds.add(
      extractSessionId(cookie),
    );
  }
}

async function sendRequest(
  baseUrl: string,
  path: string,
  client: TestClient,
  options: RequestOptions = {},
): Promise<ApiResponse> {
  const headers = new Headers();

  const method = options.method ?? "GET";

  if (client.cookie) {
    headers.set("Cookie", client.cookie);
  }

  const csrfToken =
    options.csrfToken ?? client.csrfToken;

  if (method === "POST" && csrfToken) {
    headers.set(
      "X-CSRF-Token",
      csrfToken,
    );
  }

  if (options.body !== undefined) {
    headers.set(
      "Content-Type",
      "application/json",
    );
  }

  const response = await fetch(
    `${baseUrl}${path}`,
    {
      method,
      headers,
      body:
        options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
      signal: AbortSignal.timeout(10000),
      redirect: "manual",
    },
  );

  updateClientCookie(
    client,
    response.headers,
  );

  const body =
    response.status === 204
      ? {}
      : ((await response.json()) as ApiResponseBody);

  return {
    status: response.status,
    headers: response.headers,
    body,
  };
}

function assertStatus(
  response: ApiResponse,
  expectedStatus: number,
): void {
  assert.equal(
    response.status,
    expectedStatus,
    `Expected HTTP ${expectedStatus}, received HTTP ${response.status}.`,
  );
}

function assertApiError(
  response: ApiResponse,
  expectedStatus: number,
  expectedCode: string,
): void {
  assertStatus(
    response,
    expectedStatus,
  );

  assert.equal(
    response.body.error?.code,
    expectedCode,
  );
}

function assertPublicUser(
  user: PublicUser | undefined,
  expectedRole: UserRole,
): asserts user is PublicUser {
  assert.ok(user);

  assert.equal(
    user.role,
    expectedRole,
  );

  assert.deepEqual(
    Object.keys(user).sort(),
    [
      "id",
      "fullName",
      "email",
      "phone",
      "role",
    ].sort(),
  );
}

async function obtainCsrfToken(
  baseUrl: string,
  client: TestClient,
): Promise<void> {
  const response = await sendRequest(
    baseUrl,
    "/api/security/csrf-token",
    client,
  );

  assertStatus(response, 200);

  assert.ok(client.cookie);

  const csrfToken =
    response.body.csrfToken;

  assert.ok(
    typeof csrfToken === "string" &&
      /^[a-f0-9]{64}$/.test(csrfToken),
  );

  client.csrfToken = csrfToken;
}

async function loginClient(
  baseUrl: string,
  client: TestClient,
  email: string,
  password: string,
): Promise<ApiResponse> {
  const response = await sendRequest(
    baseUrl,
    "/api/auth/login",
    client,
    {
      method: "POST",
      body: {
        email,
        password,
      },
    },
  );

  assertStatus(response, 200);

  const csrfToken =
    response.body.csrfToken;

  assert.ok(
    typeof csrfToken === "string" &&
      /^[a-f0-9]{64}$/.test(csrfToken),
  );

  client.csrfToken = csrfToken;

  assert.ok(client.cookie);

  return response;
}

async function assertSessionRemoved(
  sessionId: string,
): Promise<void> {
  const rows = await AppDataSource.query(
    `
      SELECT COUNT(*)::integer AS count
      FROM sessions
      WHERE sid = $1
    `,
    [sessionId],
  );

  assert.equal(rows[0].count, 0);
}

async function checkAuthIntegration(): Promise<void> {
  ensureTestEnvironment();

  const testEmail =
    `auth-integration-${randomUUID()}@example.com`;

  const testPassword =
    "A secure integration test passphrase";

  const registrationInput = {
    fullName: "Authentication Integration Customer",
    email: testEmail,
    phone: "43999999999",
    password: testPassword,
  };

  let server: Server | undefined;

  try {
    await AppDataSource.initialize();

    const repository =
      AppDataSource.getRepository(UserAccount);

    const testServer = await startServer();

    server = testServer.server;

    const baseUrl = testServer.baseUrl;

    const client: TestClient = {};

    // Test 1: Issue an anonymous session and CSRF token.
    await obtainCsrfToken(
      baseUrl,
      client,
    );

    console.log(
      "PASS: Anonymous session and CSRF token issued.",
    );

    // Test 2: Reject unauthenticated access.
    const anonymousResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        client,
      );

    assertApiError(
      anonymousResponse,
      401,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Unauthenticated access rejected.",
    );

    // Test 3: Reject role injection during registration.
    const roleInjectionResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/register",
        client,
        {
          method: "POST",
          body: {
            ...registrationInput,
            role: UserRole.ADMIN,
          },
        },
      );

    assertApiError(
      roleInjectionResponse,
      400,
      "VALIDATION_ERROR",
    );

    console.log(
      "PASS: Registration role injection rejected.",
    );

    // Test 4: Register a valid customer.
    const registrationResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/register",
        client,
        {
          method: "POST",
          body: registrationInput,
        },
      );

    assertStatus(
      registrationResponse,
      201,
    );

    const registeredUser =
      registrationResponse.body.user;

    assertPublicUser(
      registeredUser,
      UserRole.CUSTOMER,
    );

    assert.equal(
      registeredUser.email,
      testEmail,
    );

    const userId = registeredUser.id;

    assert.equal(
      registrationResponse.headers.get(
        "cache-control",
      ),
      "no-store",
    );

    console.log(
      "PASS: Customer registered without sensitive fields.",
    );

    // Test 5: Reject duplicate registration.
    const duplicateResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/register",
        client,
        {
          method: "POST",
          body: registrationInput,
        },
      );

    assertApiError(
      duplicateResponse,
      409,
      "EMAIL_ALREADY_EXISTS",
    );

    console.log(
      "PASS: Duplicate registration rejected.",
    );

    // Test 6: Registration must not authenticate the user.
    const afterRegistrationResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        client,
      );

    assertApiError(
      afterRegistrationResponse,
      401,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Registration does not authenticate the customer.",
    );

    // Test 7: Reject invalid login credentials.
    const invalidLoginResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/login",
        client,
        {
          method: "POST",
          body: {
            email: testEmail,
            password: "Incorrect password",
          },
        },
      );

    assertApiError(
      invalidLoginResponse,
      401,
      "INVALID_CREDENTIALS",
    );

    console.log(
      "PASS: Invalid login credentials rejected.",
    );

    // Preserve the anonymous session before login.
    const anonymousClient: TestClient = {
      ...client,
    };

    const anonymousCookie =
      anonymousClient.cookie;

    assert.ok(anonymousCookie);

    const anonymousSessionId =
      extractSessionId(anonymousCookie);

    // Test 8: Authenticate with valid credentials.
    const loginResponse =
      await loginClient(
        baseUrl,
        client,
        testEmail,
        testPassword,
      );

    assertPublicUser(
      loginResponse.body.user,
      UserRole.CUSTOMER,
    );

    assert.deepEqual(
      loginResponse.body.user,
      registeredUser,
    );

    console.log(
      "PASS: Valid login credentials accepted.",
    );

    // Test 9: Rotate the session identifier.
    assert.ok(client.cookie);

    const authenticatedSessionId =
      extractSessionId(client.cookie);

    assert.notEqual(
      authenticatedSessionId,
      anonymousSessionId,
    );

    await assertSessionRemoved(
      anonymousSessionId,
    );

    console.log(
      "PASS: Session identifier regenerated and old session removed.",
    );

    // Test 10: Rotate the CSRF token.
    assert.notEqual(
      client.csrfToken,
      anonymousClient.csrfToken,
    );

    console.log(
      "PASS: CSRF token regenerated.",
    );

    // Test 11: Reject the old anonymous session.
    const oldSessionResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        { ...anonymousClient },
      );

    assertApiError(
      oldSessionResponse,
      401,
      "UNAUTHORIZED",
    );

    const oldSessionMutation =
      await sendRequest(
        baseUrl,
        "/api/auth/logout",
        { ...anonymousClient },
        {
          method: "POST",
        },
      );

    assertApiError(
      oldSessionMutation,
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Previous anonymous session rejected.",
    );

    // Test 12: Reject the old CSRF token with the new session.
    const oldTokenResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/logout",
        client,
        {
          method: "POST",
          csrfToken: anonymousClient.csrfToken,
        },
      );

    assertApiError(
      oldTokenResponse,
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Previous CSRF token rejected.",
    );

    // Test 13: Retrieve the authenticated user.
    const currentUserResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        client,
      );

    assertStatus(
      currentUserResponse,
      200,
    );

    assert.deepEqual(
      currentUserResponse.body.user,
      registeredUser,
    );

    console.log(
      "PASS: Authenticated user retrieved.",
    );

    // Test 14: Allow customer-only access.
    const customerResponse =
      await sendRequest(
        baseUrl,
        "/__test/customer",
        client,
      );

    assertStatus(
      customerResponse,
      200,
    );

    console.log(
      "PASS: Customer-only access allowed.",
    );

    // Test 15: Reject customer access to administrative resources.
    const forbiddenResponse =
      await sendRequest(
        baseUrl,
        "/__test/admin",
        client,
      );

    assertApiError(
      forbiddenResponse,
      403,
      "FORBIDDEN",
    );

    console.log(
      "PASS: Customer access to administrative resources rejected.",
    );

    // Test 16: Allow shared access for customers.
    const sharedCustomerResponse =
      await sendRequest(
        baseUrl,
        "/__test/shared",
        client,
      );

    assertStatus(
      sharedCustomerResponse,
      200,
    );

    console.log(
      "PASS: Shared resource accessible to customer.",
    );

    // Test 17: Reject anonymous access to administrative resources.
    const anonymousAdminResponse =
      await sendRequest(
        baseUrl,
        "/__test/admin",
        {},
      );

    assertApiError(
      anonymousAdminResponse,
      401,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Anonymous administrative access rejected.",
    );

    // Test 18: Verify the current database role.
    await repository.update(
      { id: userId },
      { role: UserRole.ADMIN },
    );

    const adminResponse =
      await sendRequest(
        baseUrl,
        "/__test/admin",
        client,
      );

    assertStatus(
      adminResponse,
      200,
    );

    assertPublicUser(
      adminResponse.body.user,
      UserRole.ADMIN,
    );

    console.log(
      "PASS: Updated database role used for authorization.",
    );

    // Test 19: Reject administrator access to customer-only resources.
    const adminCustomerResponse =
      await sendRequest(
        baseUrl,
        "/__test/customer",
        client,
      );

    assertApiError(
      adminCustomerResponse,
      403,
      "FORBIDDEN",
    );

    console.log(
      "PASS: Administrator rejected from customer-only resource.",
    );

    // Test 20: Allow shared access for administrators.
    const sharedAdminResponse =
      await sendRequest(
        baseUrl,
        "/__test/shared",
        client,
      );

    assertStatus(
      sharedAdminResponse,
      200,
    );

    console.log(
      "PASS: Shared resource accessible to administrator.",
    );

    // Test 21: Immediately revoke administrative permissions.
    await repository.update(
      { id: userId },
      { role: UserRole.CUSTOMER },
    );

    const revokedAdminResponse =
      await sendRequest(
        baseUrl,
        "/__test/admin",
        client,
      );

    assertApiError(
      revokedAdminResponse,
      403,
      "FORBIDDEN",
    );

    console.log(
      "PASS: Revoked administrative permissions enforced.",
    );

    // Test 22: Reject a deactivated account with an existing session.
    const beforeDeactivation: TestClient = {
      ...client,
    };

    assert.ok(beforeDeactivation.cookie);

    const deactivatedSessionId =
      extractSessionId(
        beforeDeactivation.cookie,
      );

    await repository.update(
      { id: userId },
      { isActive: false },
    );

    const inactiveResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        client,
      );

    assertApiError(
      inactiveResponse,
      401,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Deactivated authenticated account rejected.",
    );

    // Test 23: Verify session destruction after deactivation.
    await assertSessionRemoved(
      deactivatedSessionId,
    );

    console.log(
      "PASS: Deactivated account session removed.",
    );

    // Restore the temporary account to test logout.
    await repository.update(
      { id: userId },
      { isActive: true },
    );

    const logoutClient: TestClient = {};

    await obtainCsrfToken(
      baseUrl,
      logoutClient,
    );

    await loginClient(
      baseUrl,
      logoutClient,
      testEmail,
      testPassword,
    );

    assert.ok(logoutClient.cookie);

    const beforeLogout: TestClient = {
      ...logoutClient,
    };

    const logoutSessionId =
      extractSessionId(
        logoutClient.cookie,
      );

    // Test 24: Log out.
    const logoutResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/logout",
        logoutClient,
        {
          method: "POST",
        },
      );

    assertStatus(
      logoutResponse,
      204,
    );

    assert.equal(
      logoutClient.cookie,
      undefined,
    );

    await assertSessionRemoved(
      logoutSessionId,
    );

    console.log(
      "PASS: Logout destroys session and clears cookie.",
    );

    // Test 25: Reject reuse of a logged-out session.
    const afterLogoutResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/me",
        beforeLogout,
      );

    assertApiError(
      afterLogoutResponse,
      401,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Logged-out session cannot be reused.",
    );

    // Test 26: Enforce authentication rate limiting.
    const rateLimitClient: TestClient = {};

    await obtainCsrfToken(
      baseUrl,
      rateLimitClient,
    );

    // Six authentication requests have already been made:
    // three registrations and three login attempts.
    // The shared limit allows ten requests per IP.

    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await sendRequest(
        baseUrl,
        "/api/auth/login",
        rateLimitClient,
        {
          method: "POST",
          body: {
            email: testEmail,
            password: "Incorrect password",
          },
        },
      );

      assertApiError(
        response,
        401,
        "INVALID_CREDENTIALS",
      );
    }

    const rateLimitResponse =
      await sendRequest(
        baseUrl,
        "/api/auth/login",
        rateLimitClient,
        {
          method: "POST",
          body: {
            email: testEmail,
            password: testPassword,
          },
        },
      );

    assertApiError(
      rateLimitResponse,
      429,
      "AUTH_RATE_LIMIT_EXCEEDED",
    );

    assert.ok(
      rateLimitResponse.headers.has(
        "retry-after",
      ),
    );

    console.log(
      "PASS: Authentication rate limit enforced.",
    );
  } finally {
    try {
      if (server) {
        await stopServer(server);
      }
    } finally {
      try {
        if (AppDataSource.isInitialized) {
          const sessionIds = [
            ...createdSessionIds,
          ];

          if (sessionIds.length > 0) {
            await AppDataSource.query(
              `
                DELETE FROM sessions
                WHERE sid = ANY($1::varchar[])
              `,
              [sessionIds],
            );

            const remainingSessions =
              await AppDataSource.query(
                `
                  SELECT COUNT(*)::integer AS count
                  FROM sessions
                  WHERE sid = ANY($1::varchar[])
                `,
                [sessionIds],
              );

            assert.equal(
              remainingSessions[0].count,
              0,
            );
          }

          const repository =
            AppDataSource.getRepository(UserAccount);

          await repository.delete({
            email: testEmail,
          });

          const remainingUser =
            await repository.findOneBy({
              email: testEmail,
            });

          assert.equal(
            remainingUser,
            null,
          );

          console.log(
            "PASS: Authentication integration test data removed.",
          );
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

  console.log(
    "All authentication integration tests passed.",
  );
}

checkAuthIntegration().catch(
  (error: unknown) => {
    console.error(
      "Authentication integration tests failed.",
    );

    if (error instanceof Error) {
      console.error(
        "Error type:",
        error.name,
      );

      if (error instanceof assert.AssertionError) {
        console.error(
          "Assertion operator:",
          error.operator,
        );

        console.error(error.stack?.split("\n")[1]);
      }
    }

    process.exitCode = 1;
  },
);