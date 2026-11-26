import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import type { Server } from "node:http";

import { Like } from "typeorm";

import { createApp } from "../app.js";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { closeSessionStore } from "../config/session.js";

import { BlockedPeriod } from "../entities/blocked-period.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";

import { hashPassword } from "../utils/password.js";

interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

interface BlockedPeriodData {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

interface ApiBody {
  csrfToken?: string;
  blockedPeriod?: BlockedPeriodData;
  blockedPeriods?: BlockedPeriodData[];
  error?: {
    code: string;
    message: string;
  };
}

const path = "/api/admin/blocked-periods";

const sessionIds = new Set<string>();

function ensureTestEnvironment(): void {
  if (
    env.isProduction ||
    !["localhost", "127.0.0.1", "::1"].includes(env.database.host)
  ) {
    throw new Error(
      "Blocked period tests require a local non-production database.",
    );
  }
}

function rememberCookie(client: TestClient, headers: Headers): void {
  for (const header of headers.getSetCookie()) {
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
    headers.set("X-CSRF-Token", client.csrfToken);
  }

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${baseUrl}${resourcePath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  rememberCookie(client, response.headers);

  const data: ApiBody =
    response.status === 204 ? {} : ((await response.json()) as ApiBody);

  return {
    status: response.status,
    data,
  };
}

type ApiResult = Awaited<ReturnType<typeof request>>;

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
    assert.equal(result.data.error?.code, errorCode);
  }
}

function getPeriod(result: ApiResult): BlockedPeriodData {
  assert.ok(result.data.blockedPeriod);

  return result.data.blockedPeriod;
}

async function login(
  baseUrl: string,
  email: string,
  password: string,
): Promise<TestClient> {
  const client: TestClient = {};

  const security = await request(baseUrl, "/api/security/csrf-token", client);

  expectStatus(security, 200);
  assert.ok(security.data.csrfToken);

  client.csrfToken = security.data.csrfToken;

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

  client.csrfToken = authentication.data.csrfToken;

  return client;
}

async function stopServer(server: Server): Promise<void> {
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

async function checkBlockedPeriods(): Promise<void> {
  ensureTestEnvironment();

  const testId = randomUUID();

  const titlePrefix = `Blocked Period Test ${testId}`;

  const adminEmail = `blocked-admin-${testId}@example.com`;

  const customerEmail = `blocked-customer-${testId}@example.com`;

  const password = "A secure blocked period test passphrase";

  const periodInput = {
    title: `${titlePrefix} Primary`,
    description: "Temporary test blocked period.",
    startsAt: "2030-12-10T08:00:00-03:00",
    endsAt: "2030-12-10T12:00:00-03:00",
  };

  let server: Server | undefined;

  try {
    await AppDataSource.initialize();

    const repository = AppDataSource.getRepository(BlockedPeriod);

    const userRepository = AppDataSource.getRepository(UserAccount);

    const passwordHash = await hashPassword(password);

    await userRepository.save([
      userRepository.create({
        fullName: "Blocked Period Test Administrator",
        email: adminEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      }),
      userRepository.create({
        fullName: "Blocked Period Test Customer",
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

    assert.ok(address && typeof address !== "string");

    const baseUrl = `http://127.0.0.1:${address.port}`;

    const admin = await login(baseUrl, adminEmail, password);

    const customer = await login(baseUrl, customerEmail, password);

    const create = (input: unknown, client: TestClient = admin) =>
      request(baseUrl, path, client, "POST", input);

    const update = (id: string, input: unknown, client: TestClient = admin) =>
      request(baseUrl, `${path}/${id}`, client, "PATCH", input);

    const get = (id: string) => request(baseUrl, `${path}/${id}`, admin);

    // 1. Administrative authorization.

    expectStatus(await request(baseUrl, path), 401, "UNAUTHORIZED");

    expectStatus(await request(baseUrl, path, customer), 403, "FORBIDDEN");

    expectStatus(await create(periodInput, customer), 403, "FORBIDDEN");

    console.log("PASS: Administrative authorization enforced.");

    // 2. CSRF protection.

    expectStatus(
      await request(baseUrl, path, admin, "POST", periodInput, false),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log("PASS: Blocked period creation requires CSRF protection.");

    // 3. Invalid input.

    const invalidInputs = [
      { ...periodInput, title: "" },
      { ...periodInput, title: "a".repeat(101) },
      {
        ...periodInput,
        description: "a".repeat(2001),
      },
      {
        ...periodInput,
        startsAt: "invalid-date",
      },
      {
        ...periodInput,
        startsAt: "2030-12-10",
      },
      {
        ...periodInput,
        startsAt: "2030-12-10T08:00:00",
      },
      {
        ...periodInput,
        startsAt: "2030-02-30T08:00:00Z",
      },
      {
        ...periodInput,
        startsAt: "2030-12-10T08:00:00.123456Z",
      },
      {
        ...periodInput,
        endsAt: "2030-12-10T07:00:00-03:00",
      },
      {
        ...periodInput,
        endsAt: periodInput.startsAt,
      },
      {
        ...periodInput,
        endsAt: "2030-12-10T11:00:00Z",
      },
      {
        ...periodInput,
        isActive: false,
      },
    ];

    for (const input of invalidInputs) {
      expectStatus(await create(input), 400, "VALIDATION_ERROR");
    }

    console.log("PASS: Invalid blocked period data rejected.");

    // 4. Create and normalize timestamps.

    const created = await create(periodInput);

    expectStatus(created, 201);

    const first = getPeriod(created);

    assert.equal(first.title, periodInput.title);
    assert.equal(first.isActive, true);

    assert.equal(first.startsAt, "2030-12-10T11:00:00.000Z");

    assert.equal(first.endsAt, "2030-12-10T15:00:00.000Z");

    const persisted = await repository.findOneByOrFail({
      id: first.id,
    });

    assert.equal(persisted.startsAt.toISOString(), first.startsAt);

    assert.equal(persisted.endsAt.toISOString(), first.endsAt);

    console.log("PASS: Blocked period created and timestamps normalized.");

    // 5. Retrieve and list.

    const details = await get(first.id);

    expectStatus(details, 200);

    assert.equal(getPeriod(details).id, first.id);

    const list = await request(baseUrl, path, admin);

    expectStatus(list, 200);

    assert.ok(
      list.data.blockedPeriods?.some((period) => period.id === first.id),
    );

    console.log("PASS: Administrator can retrieve and list blocked periods.");

    // 6. Overlapping periods are valid.

    const overlapping = await create({
      title: `${titlePrefix} Overlapping`,
      startsAt: "2030-12-10T10:00:00-03:00",
      endsAt: "2030-12-10T14:00:00-03:00",
    });

    expectStatus(overlapping, 201);

    const overlappingPeriod = getPeriod(overlapping);

    assert.equal(overlappingPeriod.description, null);

    console.log("PASS: Overlapping blocked periods accepted.");

    // 7. Consecutive periods are valid.

    expectStatus(
      await create({
        title: `${titlePrefix} Consecutive`,
        startsAt: "2030-12-10T12:00:00-03:00",
        endsAt: "2030-12-10T16:00:00-03:00",
      }),
      201,
    );

    console.log("PASS: Consecutive blocked periods accepted.");

    // 8. Multi-day periods.

    const vacation = await create({
      title: `${titlePrefix} Vacation`,
      startsAt: "2030-12-21T00:00:00-03:00",
      endsAt: "2031-01-05T00:00:00-03:00",
    });

    expectStatus(vacation, 201);

    assert.equal(getPeriod(vacation).endsAt, "2031-01-05T03:00:00.000Z");

    console.log("PASS: Multi-day blocked periods accepted.");

    // 9. Invalid and missing identifiers.

    expectStatus(await get("invalid-id"), 400, "VALIDATION_ERROR");

    const missingId = randomUUID();

    expectStatus(await get(missingId), 404, "BLOCKED_PERIOD_NOT_FOUND");

    expectStatus(
      await update(missingId, {
        isActive: false,
      }),
      404,
      "BLOCKED_PERIOD_NOT_FOUND",
    );

    console.log("PASS: Invalid and nonexistent identifiers handled correctly.");

    // 10. Invalid partial updates.

    const invalidUpdates = [
      {},
      {
        startsAt: "2030-12-10T13:00:00-03:00",
      },
      {
        endsAt: "2030-12-10T07:00:00-03:00",
      },
      {
        endsAt: first.startsAt,
      },
      {
        isActive: "false",
      },
    ];

    for (const input of invalidUpdates) {
      expectStatus(await update(first.id, input), 400, "VALIDATION_ERROR");
    }

    console.log("PASS: Invalid partial updates rejected.");

    // 11. Valid partial update.

    const updated = await update(first.id, {
      endsAt: "2030-12-10T13:00:00-03:00",
    });

    expectStatus(updated, 200);

    assert.equal(getPeriod(updated).startsAt, first.startsAt);

    assert.equal(getPeriod(updated).endsAt, "2030-12-10T16:00:00.000Z");

    console.log("PASS: Valid partial update preserves unchanged fields.");

    // 12. Description normalization.

    const cleared = await update(first.id, {
      description: null,
    });

    expectStatus(cleared, 200);

    assert.equal(getPeriod(cleared).description, null);

    const blank = await update(first.id, {
      description: "   ",
    });

    expectStatus(blank, 200);

    assert.equal(getPeriod(blank).description, null);

    console.log("PASS: Optional description normalized correctly.");

    // 13. Deactivation and reactivation.

    const deactivated = await update(first.id, {
      isActive: false,
    });

    expectStatus(deactivated, 200);

    assert.equal(getPeriod(deactivated).isActive, false);

    const inactiveDetails = await get(first.id);

    expectStatus(inactiveDetails, 200);

    assert.equal(getPeriod(inactiveDetails).isActive, false);

    const stillActive = await get(overlappingPeriod.id);

    expectStatus(stillActive, 200);

    assert.equal(getPeriod(stillActive).isActive, true);

    const reactivated = await update(first.id, {
      isActive: true,
    });

    expectStatus(reactivated, 200);

    assert.equal(getPeriod(reactivated).isActive, true);

    console.log(
      "PASS: Deactivation and reactivation preserve independent periods.",
    );

    // 14. Concurrent partial updates.

    const concurrentPeriod = await create({
      title: `${titlePrefix} Concurrent`,
      startsAt: "2030-12-15T08:00:00-03:00",
      endsAt: "2030-12-15T18:00:00-03:00",
    });

    expectStatus(concurrentPeriod, 201);

    const concurrentId = getPeriod(concurrentPeriod).id;

    const secondAdminSession = await login(baseUrl, adminEmail, password);

    const results = await Promise.all([
      update(
        concurrentId,
        {
          startsAt: "2030-12-15T14:00:00-03:00",
        },
        admin,
      ),
      update(
        concurrentId,
        {
          endsAt: "2030-12-15T12:00:00-03:00",
        },
        secondAdminSession,
      ),
    ]);

    assert.deepEqual(
      results.map((result) => result.status).sort((a, b) => a - b),
      [200, 400],
    );

    const invalidResult = results.find((result) => result.status === 400);

    assert.equal(invalidResult?.data.error?.code, "VALIDATION_ERROR");

    const finalPeriod = await repository.findOneByOrFail({
      id: concurrentId,
    });

    assert.ok(finalPeriod.startsAt.getTime() < finalPeriod.endsAt.getTime());

    console.log("PASS: Concurrent updates preserve a valid interval.");

    // 15. Physical deletion is not exposed.

    expectStatus(
      await request(baseUrl, `${path}/${first.id}`, admin, "DELETE"),
      404,
      "ROUTE_NOT_FOUND",
    );

    assert.ok(
      await repository.findOneBy({
        id: first.id,
      }),
    );

    console.log("PASS: Physical deletion is not exposed.");

    // 16. Blocked periods are not public.

    expectStatus(
      await request(baseUrl, "/api/blocked-periods"),
      404,
      "ROUTE_NOT_FOUND",
    );

    expectStatus(
      await request(baseUrl, `${path}/${first.id}`, customer),
      403,
      "FORBIDDEN",
    );

    expectStatus(
      await update(first.id, { isActive: false }, customer),
      403,
      "FORBIDDEN",
    );

    console.log(
      "PASS: Blocked period details are restricted to administrators.",
    );
  } finally {
    try {
      if (server?.listening) {
        await stopServer(server);
      }
    } finally {
      try {
        if (AppDataSource.isInitialized) {
          const repository = AppDataSource.getRepository(BlockedPeriod);

          const testRecords = {
            title: Like(`${titlePrefix}%`),
          };

          await repository.delete(testRecords);

          assert.equal(await repository.countBy(testRecords), 0);

          const ids = [...sessionIds];

          if (ids.length > 0) {
            await AppDataSource.query(
              `
                DELETE FROM sessions
                WHERE sid = ANY($1::varchar[])
              `,
              [ids],
            );

            const remaining = await AppDataSource.query(
              `
                  SELECT COUNT(*)::integer AS count
                  FROM sessions
                  WHERE sid = ANY($1::varchar[])
                `,
              [ids],
            );

            assert.equal(remaining[0].count, 0);
          }

          const userRepository = AppDataSource.getRepository(UserAccount);

          for (const email of [adminEmail, customerEmail]) {
            await userRepository.delete({ email });

            assert.equal(await userRepository.countBy({ email }), 0);
          }

          console.log("PASS: Blocked period integration test data removed.");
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

  console.log("All blocked period management tests passed.");
}

checkBlockedPeriods().catch((error: unknown) => {
  console.error("Blocked period management tests failed.");

  if (error instanceof Error) {
    console.error("Error type:", error.name);

    if (error instanceof assert.AssertionError) {
      console.error(error.message);
      console.error(error.stack?.split("\n")[1]);
    }
  }

  process.exitCode = 1;
});
