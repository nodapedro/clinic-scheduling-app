import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import type { Server } from "node:http";

import { createApp } from "../app.js";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { closeSessionStore } from "../config/session.js";

import { BusinessHour } from "../entities/business-hour.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";

import { hashPassword } from "../utils/password.js";

interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

interface BusinessHoursData {
  id: string;
  weekday: number;
  opensAt: string;
  closesAt: string;
  isActive: boolean;
}

interface ApiBody {
  csrfToken?: string;
  businessHours?: BusinessHoursData | BusinessHoursData[];
  error?: {
    code: string;
    message: string;
  };
}

const path = "/api/admin/business-hours";

const sessionIds = new Set<string>();
const businessHoursIds = new Set<string>();

function ensureTestEnvironment(): void {
  if (
    env.isProduction ||
    !["localhost", "127.0.0.1", "::1"].includes(
      env.database.host,
    )
  ) {
    throw new Error(
      "Business hours tests require a local non-production database.",
    );
  }
}

function rememberCookie(
  client: TestClient,
  headers: Headers,
): void {
  for (const header of headers.getSetCookie()) {
    if (
      !header.startsWith(`${env.session.name}=`)
    ) {
      continue;
    }

    const cookie = header.split(";")[0];

    if (cookie === `${env.session.name}=`) {
      client.cookie = undefined;
      continue;
    }

    client.cookie = cookie;

    const value = decodeURIComponent(
      cookie.slice(cookie.indexOf("=") + 1),
    );

    const signatureIndex = value.lastIndexOf(".");

    if (
      value.startsWith("s:") &&
      signatureIndex > 2
    ) {
      sessionIds.add(
        value.slice(2, signatureIndex),
      );
    }
  }
}

async function request(
  baseUrl: string,
  resourcePath: string,
  client: TestClient = {},
  method = "GET",
  body?: unknown,
  includeCsrf = true,
) {
  const headers = new Headers();

  if (client.cookie) {
    headers.set("Cookie", client.cookie);
  }

  if (includeCsrf && client.csrfToken) {
    headers.set(
      "X-CSRF-Token",
      client.csrfToken,
    );
  }

  if (body !== undefined) {
    headers.set(
      "Content-Type",
      "application/json",
    );
  }

  const response = await fetch(
    `${baseUrl}${resourcePath}`,
    {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    },
  );

  rememberCookie(client, response.headers);

  const data =
    response.status === 204
      ? {}
      : ((await response.json()) as ApiBody);

  if (
    method === "POST" &&
    resourcePath === path &&
    data.businessHours &&
    !Array.isArray(data.businessHours)
  ) {
    businessHoursIds.add(data.businessHours.id);
  }

  return {
    status: response.status,
    data,
  };
}

type ApiResult = Awaited<
  ReturnType<typeof request>
>;

function expectStatus(
  result: ApiResult,
  expectedStatus: number,
  errorCode?: string,
): void {
  assert.equal(
    result.status,
    expectedStatus,
    `Expected HTTP ${expectedStatus}, received ${result.status} (${result.data.error?.code ?? "no error code"}).`,
  );

  if (errorCode) {
    assert.equal(
      result.data.error?.code,
      errorCode,
    );
  }
}

function getBusinessHours(
  result: ApiResult,
): BusinessHoursData {
  const businessHours =
    result.data.businessHours;

  assert.ok(businessHours);
  assert.ok(!Array.isArray(businessHours));

  return businessHours;
}

async function login(
  baseUrl: string,
  email: string,
  password: string,
): Promise<TestClient> {
  const client: TestClient = {};

  const security = await request(
    baseUrl,
    "/api/security/csrf-token",
    client,
  );

  expectStatus(security, 200);

  assert.ok(security.data.csrfToken);

  client.csrfToken =
    security.data.csrfToken;

  const authentication = await request(
    baseUrl,
    "/api/auth/login",
    client,
    "POST",
    { email, password },
  );

  expectStatus(authentication, 200);

  assert.ok(authentication.data.csrfToken);
  assert.ok(client.cookie);

  client.csrfToken =
    authentication.data.csrfToken;

  return client;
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

async function checkBusinessHours(): Promise<void> {
  ensureTestEnvironment();

  const testId = randomUUID();

  const adminEmail =
    `hours-admin-${testId}@example.com`;

  const customerEmail =
    `hours-customer-${testId}@example.com`;

  const password =
    "A secure business hours test passphrase";

  const morning = {
    weekday: 1,
    opensAt: "08:00",
    closesAt: "12:00",
  };

  let server: Server | undefined;

  try {
    await AppDataSource.initialize();

    const repository =
      AppDataSource.getRepository(BusinessHour);

    assert.equal(
      await repository.count(),
      0,
      "Business hours tests require an empty business_hours table.",
    );

    const userRepository =
      AppDataSource.getRepository(UserAccount);

    const passwordHash =
      await hashPassword(password);

    await userRepository.save([
      userRepository.create({
        fullName: "Business Hours Test Administrator",
        email: adminEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      }),
      userRepository.create({
        fullName: "Business Hours Test Customer",
        email: customerEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
      }),
    ]);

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

    assert.ok(
      address && typeof address !== "string",
    );

    const baseUrl =
      `http://127.0.0.1:${address.port}`;

    const admin = await login(
      baseUrl,
      adminEmail,
      password,
    );

    const customer = await login(
      baseUrl,
      customerEmail,
      password,
    );

    const create = (
      input: unknown,
      client: TestClient = admin,
    ) =>
      request(
        baseUrl,
        path,
        client,
        "POST",
        input,
      );

    const update = (
      id: string,
      input: unknown,
    ) =>
      request(
        baseUrl,
        `${path}/${id}`,
        admin,
        "PATCH",
        input,
      );

    const get = (id: string) =>
      request(
        baseUrl,
        `${path}/${id}`,
        admin,
      );

    // 1. Administrative authorization.
    expectStatus(
      await request(baseUrl, path),
      401,
      "UNAUTHORIZED",
    );

    expectStatus(
      await request(baseUrl, path, customer),
      403,
      "FORBIDDEN",
    );

    expectStatus(
      await create(morning, customer),
      403,
      "FORBIDDEN",
    );

    console.log(
      "PASS: Administrative authorization enforced.",
    );

    // 2. CSRF protection.
    expectStatus(
      await request(
        baseUrl,
        path,
        admin,
        "POST",
        morning,
        false,
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Business hours creation requires CSRF protection.",
    );

    // 3. Invalid input.
    const invalidInputs = [
      { ...morning, weekday: -1 },
      { ...morning, weekday: 7 },
      { ...morning, weekday: 1.5 },
      { ...morning, opensAt: "8:00" },
      { ...morning, opensAt: "25:00" },
      { ...morning, closesAt: "12:60" },
      { ...morning, closesAt: "24:00" },
      { ...morning, closesAt: "07:00" },
      { ...morning, closesAt: "08:00" },
      { ...morning, isActive: false },
    ];

    for (const input of invalidInputs) {
      expectStatus(
        await create(input),
        400,
        "VALIDATION_ERROR",
      );
    }

    console.log(
      "PASS: Invalid business hours data rejected.",
    );

    // 4. Create a valid active period.
    const created = await create(morning);

    expectStatus(created, 201);

    const first = getBusinessHours(created);

    assert.equal(first.weekday, 1);
    assert.equal(first.opensAt, "08:00");
    assert.equal(first.closesAt, "12:00");
    assert.equal(first.isActive, true);

    const persisted =
      await repository.findOneByOrFail({
        id: first.id,
      });

    assert.equal(
      persisted.opensAt.slice(0, 5),
      "08:00",
    );

    console.log(
      "PASS: Active business hours created and persisted.",
    );

    // 5. Retrieve and list periods.
    const details = await get(first.id);

    expectStatus(details, 200);

    assert.equal(
      getBusinessHours(details).id,
      first.id,
    );

    const list = await request(
      baseUrl,
      path,
      admin,
    );

    expectStatus(list, 200);

    assert.ok(
      Array.isArray(list.data.businessHours),
    );

    assert.equal(
      list.data.businessHours.length,
      1,
    );

    console.log(
      "PASS: Administrator can retrieve and list business hours.",
    );

    // 6. Reject overlapping periods.
    expectStatus(
      await create({
        weekday: 1,
        opensAt: "10:00",
        closesAt: "13:00",
      }),
      409,
      "BUSINESS_HOURS_CONFLICT",
    );

    expectStatus(
      await create(morning),
      409,
      "BUSINESS_HOURS_CONFLICT",
    );

    console.log(
      "PASS: Overlapping and duplicate active periods rejected.",
    );

    // 7. Allow consecutive periods.
    const consecutive = await create({
      weekday: 1,
      opensAt: "12:00",
      closesAt: "14:00",
    });

    expectStatus(consecutive, 201);

    const second =
      getBusinessHours(consecutive);

    console.log(
      "PASS: Consecutive periods accepted.",
    );

    // 8. Allow separated periods.
    expectStatus(
      await create({
        weekday: 1,
        opensAt: "15:00",
        closesAt: "18:00",
      }),
      201,
    );

    console.log(
      "PASS: Separated periods accepted.",
    );

    // 9. Other weekdays are independent.
    expectStatus(
      await create({
        ...morning,
        weekday: 2,
      }),
      201,
    );

    console.log(
      "PASS: Identical periods accepted on different weekdays.",
    );

    // 10. Reject invalid identifiers and missing resources.
    expectStatus(
      await get("invalid-id"),
      400,
      "VALIDATION_ERROR",
    );

    const missingId = randomUUID();

    expectStatus(
      await get(missingId),
      404,
      "BUSINESS_HOURS_NOT_FOUND",
    );

    expectStatus(
      await update(missingId, {
        closesAt: "19:00",
      }),
      404,
      "BUSINESS_HOURS_NOT_FOUND",
    );

    console.log(
      "PASS: Invalid and nonexistent identifiers handled correctly.",
    );

    // 11. Validate partial updates against persisted values.
    expectStatus(
      await update(first.id, {}),
      400,
      "VALIDATION_ERROR",
    );

    expectStatus(
      await update(first.id, {
        opensAt: "13:00",
      }),
      400,
      "VALIDATION_ERROR",
    );

    expectStatus(
      await update(first.id, {
        closesAt: "07:00",
      }),
      400,
      "VALIDATION_ERROR",
    );

    console.log(
      "PASS: Invalid partial updates rejected.",
    );

    // 12. Update a valid period.
    const updated = await update(first.id, {
      opensAt: "07:30",
    });

    expectStatus(updated, 200);

    assert.equal(
      getBusinessHours(updated).opensAt,
      "07:30",
    );

    assert.equal(
      getBusinessHours(updated).closesAt,
      "12:00",
    );

    console.log(
      "PASS: Valid partial update preserves unchanged fields.",
    );

    // 13. Reject updates that introduce overlap.
    expectStatus(
      await update(first.id, {
        closesAt: "13:00",
      }),
      409,
      "BUSINESS_HOURS_CONFLICT",
    );

    const unchanged = await get(first.id);

    expectStatus(unchanged, 200);

    assert.equal(
      getBusinessHours(unchanged).closesAt,
      "12:00",
    );

    console.log(
      "PASS: Overlapping update rejected and original period preserved.",
    );

    // 14. Deactivation releases the interval.
    const deactivated = await update(first.id, {
      isActive: false,
    });

    expectStatus(deactivated, 200);

    assert.equal(
      getBusinessHours(deactivated).isActive,
      false,
    );

    const replacement = await create(morning);

    expectStatus(replacement, 201);

    const replacementPeriod =
      getBusinessHours(replacement);

    console.log(
      "PASS: Inactive periods do not prevent new active periods.",
    );

    // 15. Reactivation must respect overlap constraints.
    expectStatus(
      await update(first.id, {
        isActive: true,
      }),
      409,
      "BUSINESS_HOURS_CONFLICT",
    );

    expectStatus(
      await update(replacementPeriod.id, {
        isActive: false,
      }),
      200,
    );

    const reactivated = await update(first.id, {
      isActive: true,
    });

    expectStatus(reactivated, 200);

    assert.equal(
      getBusinessHours(reactivated).isActive,
      true,
    );

    console.log(
      "PASS: Reactivation respects overlap constraints.",
    );

    // 16. Changing weekdays must respect constraints.
    expectStatus(
      await update(first.id, {
        weekday: 2,
      }),
      409,
      "BUSINESS_HOURS_CONFLICT",
    );

    console.log(
      "PASS: Weekday changes respect overlap constraints.",
    );

    // 17. Concurrent overlapping creation.
    const secondAdminSession = await login(
      baseUrl,
      adminEmail,
      password,
    );

    const concurrentResults = await Promise.all([
      create({
        weekday: 3,
        opensAt: "08:00",
        closesAt: "12:00",
      }),
      create(
        {
          weekday: 3,
          opensAt: "10:00",
          closesAt: "14:00",
        },
        secondAdminSession,
      ),
    ]);

    assert.deepEqual(
      concurrentResults
        .map((result) => result.status)
        .sort((a, b) => a - b),
      [201, 409],
    );

    const conflict = concurrentResults.find(
      (result) => result.status === 409,
    );

    assert.equal(
      conflict?.data.error?.code,
      "BUSINESS_HOURS_CONFLICT",
    );

    assert.equal(
      await repository.countBy({
        weekday: 3,
        isActive: true,
      }),
      1,
    );

    console.log(
      "PASS: Concurrent overlapping periods prevented.",
    );

    // 18. Physical deletion is not exposed.
    expectStatus(
      await request(
        baseUrl,
        `${path}/${second.id}`,
        admin,
        "DELETE",
      ),
      404,
      "ROUTE_NOT_FOUND",
    );

    assert.ok(
      await repository.findOneBy({
        id: second.id,
      }),
    );

    console.log(
      "PASS: Physical deletion is not exposed.",
    );
  } finally {
    try {
      if (server?.listening) {
        await stopServer(server);
      }
    } finally {
      try {
        if (AppDataSource.isInitialized) {
          const repository =
            AppDataSource.getRepository(BusinessHour);

          for (const id of businessHoursIds) {
            await repository.delete({ id });

            assert.equal(
              await repository.countBy({ id }),
              0,
            );
          }

          const ids = [...sessionIds];

          if (ids.length > 0) {
            await AppDataSource.query(
              `
                DELETE FROM sessions
                WHERE sid = ANY($1::varchar[])
              `,
              [ids],
            );

            const remaining =
              await AppDataSource.query(
                `
                  SELECT COUNT(*)::integer AS count
                  FROM sessions
                  WHERE sid = ANY($1::varchar[])
                `,
                [ids],
              );

            assert.equal(
              remaining[0].count,
              0,
            );
          }

          const userRepository =
            AppDataSource.getRepository(UserAccount);

          for (const email of [
            adminEmail,
            customerEmail,
          ]) {
            await userRepository.delete({ email });

            assert.equal(
              await userRepository.countBy({ email }),
              0,
            );
          }

          console.log(
            "PASS: Business hours integration test data removed.",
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
    "All business hours management tests passed.",
  );
}

checkBusinessHours().catch(
  (error: unknown) => {
    console.error(
      "Business hours management tests failed.",
    );

    if (error instanceof Error) {
      console.error("Error type:", error.name);

      if (error instanceof assert.AssertionError) {
        console.error(error.message);
        console.error(
          error.stack?.split("\n")[1],
        );
      }
    }

    process.exitCode = 1;
  },
);