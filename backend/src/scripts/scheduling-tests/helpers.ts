import assert from "node:assert/strict";
import { env } from "../../config/env.js";
import { clinicTimeToUtc } from "../../utils/clinic-time.js";
import type { TimeInterval } from "../../utils/availability.js";
import type { AppointmentStatus } from "../../enums/appointment-status.enum.js";
import type { Service } from "../../entities/service.entity.js";
import type { Repository } from "typeorm";

export function utc(date: string, time: string): Date {
  const result = clinicTimeToUtc(date, time);

  assert.ok(result);

  return result;
}

export function interval(date: string, start: string, end: string): TimeInterval {
  return {
    startsAt: utc(date, start),
    endsAt: utc(date, end),
  };
}

export interface TestClient {
  cookie?: string;
  csrfToken?: string;
}

export interface AppointmentTestData {
  id: string;
  customerId: string;
  serviceId: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  priceSnapshot: string;
  durationSnapshot: number;
  createdAt: string;
  updatedAt: string;
  serviceName?: string;
  customerName?: string;
  customerPhone?: string;
}

interface AvailabilityBody {
  serviceId?: string;
  date?: string;
  timezone?: string;
  durationMinutes?: number;
  slotIntervalMinutes?: number;
  availableDates?: string[];
  days?: { date: string; count: number }[];
  slots?: {
    startsAt: string;
    endsAt: string;
  }[];
  csrfToken?: string;
  error?: {
    code: string;
    details?: {
      field: string;
      code: string;
    }[];
  };
  appointment?: AppointmentTestData;

  appointments?: AppointmentTestData[];

  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const sessionIds = new Set<string>();

export async function request(
  baseUrl: string,
  path: string,
  client: TestClient = {},
  method = "GET",
  body?: unknown,
) {
  const headers = new Headers();

  if (client.cookie) {
    headers.set("Cookie", client.cookie);
  }

  if (client.csrfToken) {
    headers.set("X-CSRF-Token", client.csrfToken);
  }

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  for (const header of response.headers.getSetCookie()) {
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

  return {
    status: response.status,
    headers: response.headers,
    data: (await response.json()) as AvailabilityBody,
  };
}

export async function login(
  baseUrl: string,
  email: string,
  password: string,
): Promise<TestClient> {
  const client: TestClient = {};

  const security = await request(baseUrl, "/api/security/csrf-token", client);

  assert.equal(security.status, 200);
  assert.ok(security.data.csrfToken);

  client.csrfToken = security.data.csrfToken;

  const authentication = await request(
    baseUrl,
    "/api/auth/login",
    client,
    "POST",
    { email, password },
  );

  assert.equal(authentication.status, 200);
  assert.ok(authentication.data.csrfToken);
  assert.ok(client.cookie);

  client.csrfToken = authentication.data.csrfToken;

  return client;
}


export interface SchedulingContext {
  baseUrl: string;
  customer: TestClient;
  admin: TestClient;
  date: string;
  today: string;
  serviceId: string;
  otherServiceId: string;
  customerId: string;
  otherCustomerId: string;
  adminId: string;
  customerEmail: string;
  otherCustomerEmail: string;
  adminEmail: string;
  password: string;
  blockedIds: string[];
  appointmentIds: string[];
  hoursIds: string[];
  services: Repository<Service>;
  availabilityPath: (date?: string, serviceId?: string) => string;
}
