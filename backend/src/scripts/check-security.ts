import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { UserRole } from "../enums/user-role.enum.js";

interface TestSession {
  id: string;
  cookie: string;
  csrfToken: string;
}

interface ApiResponse {
  status: number;
  headers: Headers;
  data: {
    csrfToken?: string;
    error?: {
      code: string;
      message: string;
    };
  };
}

interface TestServer {
  process: ChildProcess;
  baseUrl: string;
}

const createdSessionIds = new Set<string>();

function ensureTestEnvironment(): void {
  if (env.isProduction) {
    throw new Error(
      "Security tests must not run in production.",
    );
  }

  const localHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
  ]);

  if (!localHosts.has(env.database.host)) {
    throw new Error(
      "Security tests require a local database.",
    );
  }
}

async function runChildServer(): Promise<void> {
  const { createApp } = await import("../app.js");

  const { closeSessionStore } = await import(
    "../config/session.js"
  );

  await AppDataSource.initialize();

  const server = createServer(createApp());

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);

    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error(
      "Unable to determine test server address.",
    );
  }

  process.once("message", async (message) => {
    if (message !== "shutdown") {
      return;
    }

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

      await closeSessionStore();

      await AppDataSource.destroy();

      process.exit(0);
    } catch {
      process.exit(1);
    }
  });

  process.send?.({
    port: address.port,
  });
}

async function startTestServer(): Promise<TestServer> {
  const scriptPath = fileURLToPath(import.meta.url);

  const child = fork(
    scriptPath,
    ["--test-server"],
    {
      execArgv: ["--import", "tsx"],

      stdio: [
        "ignore",
        "ignore",
        "ignore",
        "ipc",
      ],
    },
  );

  const port = await new Promise<number>(
    (resolve, reject) => {
      const timeout = setTimeout(() => {
        child.kill();

        reject(
          new Error("Test server startup timed out."),
        );
      }, 15000);

      child.once("error", (error) => {
        clearTimeout(timeout);

        reject(error);
      });

      child.once("exit", (code) => {
        clearTimeout(timeout);

        reject(
          new Error(
            `Test server exited with code ${code}.`,
          ),
        );
      });

      child.once("message", (message) => {
        clearTimeout(timeout);

        const result = message as {
          port?: number;
        };

        if (typeof result.port !== "number") {
          child.kill();

          reject(
            new Error("Invalid test server response."),
          );

          return;
        }

        resolve(result.port);
      });
    },
  );

  return {
    process: child,

    baseUrl: `http://127.0.0.1:${port}`,
  };
}

async function stopTestServer(
  server: TestServer,
): Promise<void> {
  const child = server.process;

  if (
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill();

      reject(
        new Error("Test server shutdown timed out."),
      );
    }, 15000);

    child.once("exit", (code) => {
      clearTimeout(timeout);

      if (code !== 0) {
        reject(
          new Error(
            `Test server exited with code ${code}.`,
          ),
        );

        return;
      }

      resolve();
    });

    child.send("shutdown");
  });
}

async function sendRequest(
  baseUrl: string,
  path: string,
  options: {
    method?: string;
    cookie?: string;
    csrfToken?: string;
  } = {},
): Promise<ApiResponse> {
  const headers = new Headers();

  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }

  if (options.csrfToken) {
    headers.set(
      "X-CSRF-Token",
      options.csrfToken,
    );
  }

  const method = options.method ?? "GET";

  if (method === "POST") {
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

      body: method === "POST"
        ? "{}"
        : undefined,

      signal: AbortSignal.timeout(5000),
    },
  );

  return {
    status: response.status,

    headers: response.headers,

    data: await response.json() as ApiResponse["data"],
  };
}

function extractSessionId(cookie: string): string {
  const encodedValue = cookie.slice(
    cookie.indexOf("=") + 1,
  );

  const signedValue = decodeURIComponent(
    encodedValue,
  );

  assert.ok(
    signedValue.startsWith("s:"),
    "Session cookie must be signed.",
  );

  const signatureSeparator =
    signedValue.lastIndexOf(".");

  assert.ok(signatureSeparator > 2);

  return signedValue.slice(
    2,
    signatureSeparator,
  );
}

async function createTestSession(
  baseUrl: string,
): Promise<TestSession> {
  const response = await sendRequest(
    baseUrl,
    "/api/security/csrf-token",
  );

  assert.equal(response.status, 200);

  const setCookie = response.headers.get(
    "set-cookie",
  );

  assert.ok(setCookie);

  const cookie = setCookie.split(";")[0];

  const id = extractSessionId(cookie);

  createdSessionIds.add(id);

  assert.ok(
    cookie.startsWith(`${env.session.name}=`),
  );

  assert.match(setCookie, /;\s*HttpOnly/i);

  assert.match(
    setCookie,
    /;\s*SameSite=Lax/i,
  );

  assert.equal(
    response.headers.get("cache-control"),
    "no-store",
  );

  assert.ok(response.data.csrfToken);

  assert.match(
    response.data.csrfToken,
    /^[a-f0-9]{64}$/,
  );

  return {
    id,

    cookie,

    csrfToken: response.data.csrfToken,
  };
}

async function assertApiError(
  response: ApiResponse,
  expectedStatus: number,
  expectedCode: string,
): Promise<void> {
  assert.equal(
    response.status,
    expectedStatus,
  );

  assert.equal(
    response.data.error?.code,
    expectedCode,
  );
}

async function checkSecurity(): Promise<void> {
  ensureTestEnvironment();

  let server: TestServer | undefined;

  try {
    await AppDataSource.initialize();

    server = await startTestServer();

    const baseUrl = server.baseUrl;

    // API responses, including errors, must never be cached.
    const health = await sendRequest(baseUrl, "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("Cache-Control"), "no-store");
    const missing = await sendRequest(baseUrl, "/api/__integration_missing__");
    await assertApiError(missing, 404, "ROUTE_NOT_FOUND");
    assert.equal(missing.headers.get("Cache-Control"), "no-store");
    console.log("PASS: API responses and errors are not cacheable.");

    // Test 1: Issue a valid CSRF token and session.
    const sessionA = await createTestSession(
      baseUrl,
    );

    console.log(
      "PASS: CSRF token and session issued.",
    );

    // Test 2: Verify cookie security attributes.
    console.log(
      "PASS: Session cookie security attributes verified.",
    );

    // Test 3: Reject a request without a token.
    await assertApiError(
      await sendRequest(
        baseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionA.cookie,
        },
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Missing CSRF token rejected.",
    );

    // Test 4: Reject an invalid token.
    await assertApiError(
      await sendRequest(
        baseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionA.cookie,
          csrfToken: "invalid-token",
        },
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Invalid CSRF token rejected.",
    );

    // Test 5: Reject a token without its session.
    await assertApiError(
      await sendRequest(
        baseUrl,
        "/api/unknown",
        {
          method: "POST",
          csrfToken: sessionA.csrfToken,
        },
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: CSRF token without session rejected.",
    );

    // Test 6: Reject a token from another session.
    const sessionB = await createTestSession(
      baseUrl,
    );

    assert.notEqual(
      sessionA.id,
      sessionB.id,
    );

    assert.notEqual(
      sessionA.csrfToken,
      sessionB.csrfToken,
    );

    await assertApiError(
      await sendRequest(
        baseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionB.cookie,
          csrfToken: sessionA.csrfToken,
        },
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: CSRF token from another session rejected.",
    );

    // Test 7: Accept a matching token and session.
    await assertApiError(
      await sendRequest(
        baseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionA.cookie,
          csrfToken: sessionA.csrfToken,
        },
      ),
      404,
      "ROUTE_NOT_FOUND",
    );

    console.log(
      "PASS: Valid CSRF token and session accepted.",
    );

    // Test 8: Verify PostgreSQL persistence.
    const persistedSessions =
      await AppDataSource.query(
        `
          SELECT
            sess ->> 'csrfToken' AS csrf_token,
            expire > NOW() AS active
          FROM sessions
          WHERE sid = $1
        `,
        [sessionA.id],
      );

    assert.equal(
      persistedSessions.length,
      1,
    );

    assert.equal(
      persistedSessions[0].csrf_token,
      sessionA.csrfToken,
    );

    assert.equal(
      persistedSessions[0].active,
      true,
    );

    console.log(
      "PASS: Session persisted in PostgreSQL.",
    );

    // Test 9: Restart the application process.
    await stopTestServer(server);

    server = undefined;

    server = await startTestServer();

    const restartedBaseUrl = server.baseUrl;

    const recoveredSession =
      await sendRequest(
        restartedBaseUrl,
        "/api/security/csrf-token",
        {
          cookie: sessionA.cookie,
        },
      );

    assert.equal(
      recoveredSession.status,
      200,
    );

    assert.equal(
      recoveredSession.data.csrfToken,
      sessionA.csrfToken,
    );

    console.log(
      "PASS: Session recovered after application restart.",
    );

    // Test 10: Simulate idle expiration.
    await AppDataSource.query(
      `
        UPDATE sessions
        SET expire = NOW() - INTERVAL '1 minute'
        WHERE sid = $1
      `,
      [sessionA.id],
    );

    await assertApiError(
      await sendRequest(
        restartedBaseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionA.cookie,
          csrfToken: sessionA.csrfToken,
        },
      ),
      403,
      "INVALID_CSRF_TOKEN",
    );

    console.log(
      "PASS: Expired idle session rejected.",
    );

    // Test 11: Simulate absolute expiration.
    const expiredSessionData = {
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        role: UserRole.CUSTOMER,
      },

      authenticatedAt:
        Date.now() -
        env.session.absoluteTimeoutMs -
        60000,
    };

    await AppDataSource.query(
      `
        UPDATE sessions
        SET
          sess = (
            sess::jsonb || $1::jsonb
          )::json,

          expire = NOW() + INTERVAL '10 minutes'

        WHERE sid = $2
      `,
      [
        JSON.stringify(expiredSessionData),
        sessionB.id,
      ],
    );

    const expiredResponse =
      await sendRequest(
        restartedBaseUrl,
        "/api/unknown",
        {
          method: "POST",
          cookie: sessionB.cookie,
          csrfToken: sessionB.csrfToken,
        },
      );

    await assertApiError(
      expiredResponse,
      401,
      "SESSION_EXPIRED",
    );

    const remainingSession =
      await AppDataSource.query(
        `
          SELECT sid
          FROM sessions
          WHERE sid = $1
        `,
        [sessionB.id],
      );

    assert.equal(
      remainingSession.length,
      0,
    );

    console.log(
      "PASS: Absolute session expiration enforced.",
    );

    // Test 12: Verify CSRF rate limiting.
    const sessionC = await createTestSession(
      restartedBaseUrl,
    );

    // Two requests have already been made
    // to the CSRF endpoint after restart.
    for (let index = 0; index < 28; index++) {
      const response = await sendRequest(
        restartedBaseUrl,
        "/api/security/csrf-token",
        {
          cookie: sessionC.cookie,
        },
      );

      assert.equal(response.status, 200);
    }

    const rateLimitedResponse =
      await sendRequest(
        restartedBaseUrl,
        "/api/security/csrf-token",
        {
          cookie: sessionC.cookie,
        },
      );

    await assertApiError(
      rateLimitedResponse,
      429,
      "CSRF_RATE_LIMIT_EXCEEDED",
    );

    assert.ok(
      rateLimitedResponse.headers.has(
        "retry-after",
      ),
    );

    console.log(
      "PASS: CSRF rate limit enforced.",
    );

  } finally {
    try {
      if (server) {
        await stopTestServer(server);
      }
    } finally {
      if (AppDataSource.isInitialized) {
        try {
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

            const remaining =
              await AppDataSource.query(
                `
                  SELECT COUNT(*)::integer AS count
                  FROM sessions
                  WHERE sid = ANY($1::varchar[])
                `,
                [sessionIds],
              );

            assert.equal(
              remaining[0].count,
              0,
            );

            console.log(
              "PASS: Test sessions removed.",
            );
          }
        } finally {
          await AppDataSource.destroy();
        }
      }
    }
  }

  console.log(
    "All security validation tests passed.",
  );
}

if (process.argv.includes("--test-server")) {
  runChildServer().catch(() => {
    process.exit(1);
  });
} else {
  checkSecurity().catch((error: unknown) => {
    console.error(
      "Security validation failed.",
    );

    if (error instanceof Error) {
      console.error(
        "Error type:",
        error.name,
      );
    }

    process.exitCode = 1;
  });
}