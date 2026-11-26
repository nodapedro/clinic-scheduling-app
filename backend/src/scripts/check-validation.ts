import assert from "node:assert/strict";
import { createServer } from "node:http";

import express from "express";
import { z } from "zod";

import {
  validateRequest,
} from "../middlewares/validate-request.middleware.js";

import {
  errorHandlerMiddleware,
} from "../middlewares/error-handler.middleware.js";

import {
  emailSchema,
  fullNameSchema,
  phoneSchema,
  idParamsSchema,
} from "../validators/common.schema.js";

const validationSchema = z.strictObject({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
});

async function checkValidation(): Promise<void> {
  const app = express();

  app.use(express.json());

  app.post(
    "/validate",
    validateRequest(validationSchema),
    (_request, response) => {
      response.status(200).json(response.locals.body);
    },
  );

  app.get(
    "/validate/:id",
    validateRequest(idParamsSchema, "params"),
    (_request, response) => {
      response.status(200).json(response.locals.params);
    },
  );

  app.get(
    "/query",
    validateRequest(
      z.strictObject({
        page: z.coerce.number().int().min(1),
      }),
      "query",
    ),
    (_request, response) => {
      response.status(200).json(response.locals.query);
    },
  );

  app.use(errorHandlerMiddleware);

  const server = createServer(app);

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => resolve());
    });

    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Unable to determine test server address.");
    }

    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function sendRequest(body: unknown) {
      const response = await fetch(`${baseUrl}/validate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      return {
        status: response.status,
        data: await response.json(),
      };
    }

    const validBody = {
      fullName: "  Validation Customer  ",
      email: "  CUSTOMER@EXAMPLE.COM  ",
      phone: "(43) 99999-9999",
    };

    // Test 1: Accept and normalize valid input.
    const validResult = await sendRequest(validBody);

    assert.equal(validResult.status, 200);

    assert.deepEqual(validResult.data, {
      fullName: "Validation Customer",
      email: "customer@example.com",
      phone: "43999999999",
    });

    console.log("PASS: Valid input accepted and normalized.");

    // Test 2: Reject invalid email.
    const invalidEmailResult = await sendRequest({
      ...validBody,
      email: "invalid-email",
    });

    assert.equal(invalidEmailResult.status, 400);

    assert.equal(
      invalidEmailResult.data.error.code,
      "VALIDATION_ERROR",
    );

    assert.deepEqual(
      invalidEmailResult.data.error.details,
      [
        {
          field: "email",
          code: "INVALID_EMAIL",
        },
      ],
    );

    console.log("PASS: Invalid email rejected.");

    // Test 3: Reject missing required field.
    const missingFieldResult = await sendRequest({
      email: validBody.email,
      phone: validBody.phone,
    });

    assert.equal(missingFieldResult.status, 400);

    assert.ok(
      missingFieldResult.data.error.details.some(
        (detail: { field: string; code: string }) =>
          detail.field === "fullName" &&
          detail.code === "REQUIRED_FIELD",
      ),
    );

    console.log("PASS: Missing required field rejected.");

    // Test 4: Reject unknown fields.
    const unknownFieldResult = await sendRequest({
      ...validBody,
      role: "ADMIN",
    });

    assert.equal(unknownFieldResult.status, 400);

    assert.ok(
      unknownFieldResult.data.error.details.some(
        (detail: { code: string }) =>
          detail.code === "UNRECOGNIZED_FIELDS",
      ),
    );

    console.log("PASS: Unknown field rejected.");

    // Test 5: Reject invalid phone.
    const invalidPhoneResult = await sendRequest({
      ...validBody,
      phone: "123",
    });

    assert.equal(invalidPhoneResult.status, 400);

    assert.ok(
      invalidPhoneResult.data.error.details.some(
        (detail: { field: string; code: string }) =>
          detail.field === "phone" &&
          detail.code === "INVALID_PHONE",
      ),
    );

    console.log("PASS: Invalid phone rejected.");

    // Test 6: Reject invalid UUID route parameter.
    const invalidIdResponse = await fetch(
      `${baseUrl}/validate/invalid-id`,
    );

    assert.equal(invalidIdResponse.status, 400);

    const invalidIdData = await invalidIdResponse.json();

    assert.deepEqual(invalidIdData.error.details, [
      {
        field: "id",
        code: "INVALID_UUID",
      },
    ]);

    console.log("PASS: Invalid UUID parameter rejected.");

    // Test 7: Accept and normalize query parameters.
    const queryResponse = await fetch(
      `${baseUrl}/query?page=2`,
    );

    assert.equal(queryResponse.status, 200);

    assert.deepEqual(await queryResponse.json(), {
      page: 2,
    });

    console.log("PASS: Query parameter validated.");

    console.log("All request validation tests passed.");
  } finally {
    if (server.listening) {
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
  }
}

checkValidation().catch((error: unknown) => {
  console.error("Validation tests failed:", error);

  process.exitCode = 1;
});