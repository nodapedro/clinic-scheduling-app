import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import type { Server } from "node:http";

import { createApp } from "../app.js";
import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { closeSessionStore } from "../config/session.js";

import { Service } from "../entities/service.entity.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";

import { hashPassword } from "../utils/password.js";

interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

interface ApiBody {
  csrfToken?: string;
  service?: Service;
  services?: Service[];
  error?: {
    code: string;
    message: string;
  };
}

const sessionIds = new Set<string>();

function ensureTestEnvironment(): void {
  if (
    env.isProduction ||
    !["localhost", "127.0.0.1", "::1"].includes(
      env.database.host,
    )
  ) {
    throw new Error(
      "Service tests require a local non-production database.",
    );
  }
}

function rememberCookie(
  client: TestClient,
  headers: Headers,
): void {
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
  path: string,
  expectedStatus: number,
  client: TestClient = {},
  method = "GET",
  body?: unknown,
  includeCsrf = true,
): Promise<ApiBody> {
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
    `${baseUrl}${path}`,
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

  assert.equal(
    response.status,
    expectedStatus,
    `${method} ${path}: unexpected HTTP status.`,
  );

  if (response.status === 204) {
    return {};
  }

  return (await response.json()) as ApiBody;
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
    200,
    client,
  );

  assert.ok(security.csrfToken);

  client.csrfToken = security.csrfToken;

  const authentication = await request(
    baseUrl,
    "/api/auth/login",
    200,
    client,
    "POST",
    { email, password },
  );

  assert.ok(authentication.csrfToken);
  assert.ok(client.cookie);

  client.csrfToken = authentication.csrfToken;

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

async function checkServices(): Promise<void> {
  ensureTestEnvironment();

  const testId = randomUUID();

  const testName = `Service Test ${testId}`;

  const adminEmail =
    `service-admin-${testId}@example.com`;

  const customerEmail =
    `service-customer-${testId}@example.com`;

  const password =
    "A secure service test passphrase";

  const publicPath = "/api/services";
  const adminPath = "/api/admin/services";

  const testInput = {
    name: testName,
    description: "Temporary test service.",
    durationMinutes: 60,
    price: "120.5",
  };

  let server: Server | undefined;

  try {
    await AppDataSource.initialize();

    const userRepository =
      AppDataSource.getRepository(UserAccount);

    const passwordHash =
      await hashPassword(password);

    await userRepository.save([
      userRepository.create({
        fullName: "Service Test Administrator",
        email: adminEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      }),
      userRepository.create({
        fullName: "Service Test Customer",
        email: customerEmail,
        phone: "43999999999",
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
      }),
    ]);

    server = createServer(createApp());

    const testServer = server;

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

    // 1. Public catalog is accessible without login.
    const publicCatalog = await request(
      baseUrl,
      publicPath,
      200,
    );

    assert.ok(
      Array.isArray(publicCatalog.services),
    );

    assert.ok(
      publicCatalog.services.every(
        (service) => service.isActive,
      ),
    );

    console.log(
      "PASS: Public catalog accessible without authentication.",
    );

    // 2. Anonymous users cannot access admin routes.
    const unauthorized = await request(
      baseUrl,
      adminPath,
      401,
    );

    assert.equal(
      unauthorized.error?.code,
      "UNAUTHORIZED",
    );

    console.log(
      "PASS: Anonymous administrative access rejected.",
    );

    // 3. Customers cannot access admin routes.
    const forbidden = await request(
      baseUrl,
      adminPath,
      403,
      customer,
    );

    assert.equal(
      forbidden.error?.code,
      "FORBIDDEN",
    );

    await request(
      baseUrl,
      adminPath,
      403,
      customer,
      "POST",
      testInput,
    );

    console.log(
      "PASS: Customer administrative access rejected.",
    );

    // 4. Administrators can list services.
    const adminCatalog = await request(
      baseUrl,
      adminPath,
      200,
      admin,
    );

    assert.ok(
      Array.isArray(adminCatalog.services),
    );

    console.log(
      "PASS: Administrator can access service catalog.",
    );

    // 5. Administrative mutations require CSRF protection.
    const csrfError = await request(
      baseUrl,
      adminPath,
      403,
      admin,
      "POST",
      testInput,
      false,
    );

    assert.equal(
      csrfError.error?.code,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Service creation requires a valid CSRF token.",
    );

    // 6. Invalid service data is rejected.
    const invalidInputs = [
      { ...testInput, name: "" },
      { ...testInput, price: "-10.00" },
      { ...testInput, price: "120.999" },
      { ...testInput, price: 120 },
      { ...testInput, durationMinutes: 0 },
      { ...testInput, durationMinutes: 30.5 },
      { ...testInput, durationMinutes: 1441 },
      { ...testInput, isActive: false },
    ];

    for (const input of invalidInputs) {
      const invalid = await request(
        baseUrl,
        adminPath,
        400,
        admin,
        "POST",
        input,
      );

      assert.equal(
        invalid.error?.code,
        "VALIDATION_ERROR",
      );
    }

    console.log(
      "PASS: Invalid service data and unknown fields rejected.",
    );

    // 7. Administrator creates an active service.
    const created = await request(
      baseUrl,
      adminPath,
      201,
      admin,
      "POST",
      testInput,
    );

    assert.ok(created.service);

    const serviceId = created.service.id;

    assert.equal(created.service.name, testName);
    assert.equal(created.service.price, "120.50");
    assert.equal(created.service.durationMinutes, 60);
    assert.equal(created.service.isActive, true);

    const repository =
      AppDataSource.getRepository(Service);

    const persisted = await repository.findOneByOrFail({
      id: serviceId,
    });

    assert.equal(persisted.price, "120.50");

    console.log(
      "PASS: Active service created and persisted.",
    );

    // 8. Active service is visible publicly.
    const visible = await request(
      baseUrl,
      `${publicPath}/${serviceId}`,
      200,
    );

    assert.equal(
      visible.service?.id,
      serviceId,
    );

    const activeList = await request(
      baseUrl,
      publicPath,
      200,
    );

    assert.ok(
      activeList.services?.some(
        (service) => service.id === serviceId,
      ),
    );

    console.log(
      "PASS: Active service visible in public catalog.",
    );

    // 9. Invalid UUID parameters are rejected.
    await request(
      baseUrl,
      `${publicPath}/invalid-id`,
      400,
    );

    console.log(
      "PASS: Invalid service identifier rejected.",
    );

    // 10. Nonexistent services return HTTP 404.
    const missingId = randomUUID();

    const missing = await request(
      baseUrl,
      `${publicPath}/${missingId}`,
      404,
    );

    assert.equal(
      missing.error?.code,
      "SERVICE_NOT_FOUND",
    );

    await request(
      baseUrl,
      `${adminPath}/${missingId}`,
      404,
      admin,
    );

    await request(
      baseUrl,
      `${adminPath}/${missingId}`,
      404,
      admin,
      "PATCH",
      { price: "100.00" },
    );

    console.log(
      "PASS: Nonexistent services return HTTP 404.",
    );

    // 11. Empty updates are rejected.
    await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      400,
      admin,
      "PATCH",
      {},
    );

    console.log(
      "PASS: Empty service update rejected.",
    );

    // 12. Partial updates preserve unchanged fields.
    const updated = await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      200,
      admin,
      "PATCH",
      {
        price: "150.00",
        durationMinutes: 90,
      },
    );

    assert.equal(updated.service?.price, "150.00");
    assert.equal(updated.service?.durationMinutes, 90);
    assert.equal(updated.service?.name, testName);
    assert.equal(updated.service?.isActive, true);

    console.log(
      "PASS: Partial service update successful.",
    );

    // 13. Description can be explicitly cleared.
    const cleared = await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      200,
      admin,
      "PATCH",
      {
        description: null,
      },
    );

    assert.equal(cleared.service?.description, null);

    console.log(
      "PASS: Optional service description cleared.",
    );

    // 14. Service can be deactivated.
    const deactivated = await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      200,
      admin,
      "PATCH",
      {
        isActive: false,
      },
    );

    assert.equal(
      deactivated.service?.isActive,
      false,
    );

    console.log(
      "PASS: Service successfully deactivated.",
    );

    // 15. Inactive services are hidden from public endpoints.
    const hidden = await request(
      baseUrl,
      `${publicPath}/${serviceId}`,
      404,
    );

    assert.equal(
      hidden.error?.code,
      "SERVICE_NOT_FOUND",
    );

    const filteredList = await request(
      baseUrl,
      publicPath,
      200,
    );

    assert.ok(
      !filteredList.services?.some(
        (service) => service.id === serviceId,
      ),
    );

    console.log(
      "PASS: Inactive service hidden from public catalog.",
    );

    // 16. Administrators can still access inactive services.
    const inactive = await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      200,
      admin,
    );

    assert.equal(
      inactive.service?.isActive,
      false,
    );

    const allServices = await request(
      baseUrl,
      adminPath,
      200,
      admin,
    );

    assert.ok(
      allServices.services?.some(
        (service) =>
          service.id === serviceId &&
          !service.isActive,
      ),
    );

    console.log(
      "PASS: Inactive service remains accessible to administrators.",
    );

    // 17. Service can be reactivated.
    await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      200,
      admin,
      "PATCH",
      {
        isActive: true,
      },
    );

    const reactivated = await request(
      baseUrl,
      `${publicPath}/${serviceId}`,
      200,
    );

    assert.equal(
      reactivated.service?.isActive,
      true,
    );

    console.log(
      "PASS: Reactivated service visible publicly.",
    );

    // 18. Physical deletion is not exposed.
    await request(
      baseUrl,
      `${adminPath}/${serviceId}`,
      404,
      admin,
      "DELETE",
    );

    assert.ok(
      await repository.findOneBy({
        id: serviceId,
      }),
    );

    console.log(
      "PASS: Physical service deletion is not exposed.",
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
            AppDataSource.getRepository(Service);

          await repository.delete({
            name: testName,
          });

          assert.equal(
            await repository.countBy({
              name: testName,
            }),
            0,
          );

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

            assert.equal(remaining[0].count, 0);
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
            "PASS: Service integration test data removed.",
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
    "All service management tests passed.",
  );
}

checkServices().catch((error: unknown) => {
  console.error(
    "Service management tests failed.",
  );

  if (error instanceof Error) {
    console.error("Error type:", error.name);

    if (error instanceof assert.AssertionError) {
      console.error("Operator:", error.operator);
      console.error(error.stack?.split("\n")[1]);
    }
  }

  process.exitCode = 1;
});