import assert from "node:assert/strict";

import {
  hashPassword,
  verifyPassword,
  passwordNeedsRehash,
} from "../utils/password.js";

import {
  registerSchema,
  loginSchema,
} from "../validators/auth.schema.js";

async function checkAuthFoundation(): Promise<void> {
  const password = "A secure test passphrase";

  // Test 1: Generate an Argon2id hash.
  const passwordHash = await hashPassword(password);

  assert.notEqual(passwordHash, password);

  assert.ok(
    passwordHash.startsWith("$argon2id$"),
  );

  assert.ok(passwordHash.length <= 255);

  console.log(
    "PASS: Argon2id password hash generated.",
  );

  // Test 2: Verify the correct password.
  assert.equal(
    await verifyPassword(password, passwordHash),
    true,
  );

  console.log(
    "PASS: Correct password verified.",
  );

  // Test 3: Reject an incorrect password.
  assert.equal(
    await verifyPassword(
      "Incorrect password",
      passwordHash,
    ),
    false,
  );

  console.log(
    "PASS: Incorrect password rejected.",
  );

  // Test 4: Generate different hashes for the same password.
  const secondHash = await hashPassword(password);

  assert.notEqual(passwordHash, secondHash);

  assert.equal(
    await verifyPassword(password, secondHash),
    true,
  );

  console.log(
    "PASS: Unique password salts verified.",
  );

  // Test 5: Preserve passwords exactly as provided.
  const passwordWithSpaces =
    "  A password with spaces  ";

  const spacesHash = await hashPassword(
    passwordWithSpaces,
  );

  assert.equal(
    await verifyPassword(
      passwordWithSpaces,
      spacesHash,
    ),
    true,
  );

  assert.equal(
    await verifyPassword(
      passwordWithSpaces.trim(),
      spacesHash,
    ),
    false,
  );

  console.log(
    "PASS: Password whitespace preserved.",
  );

  // Test 6: Verify current hashing parameters.
  assert.equal(
    passwordNeedsRehash(passwordHash),
    false,
  );

  console.log(
    "PASS: Current hashing parameters verified.",
  );

  const validRegistration = {
    fullName: "  Validation Customer  ",
    email: "  CUSTOMER@EXAMPLE.COM  ",
    phone: "(43) 99999-9999",
    password,
  };

  // Test 7: Accept and normalize valid registration data.
  const registrationResult =
    registerSchema.safeParse(validRegistration);

  assert.equal(registrationResult.success, true);

  if (!registrationResult.success) {
    throw new Error(
      "Valid registration was rejected.",
    );
  }

  assert.deepEqual(registrationResult.data, {
    fullName: "Validation Customer",
    email: "customer@example.com",
    phone: "43999999999",
    password,
  });

  console.log(
    "PASS: Registration data validated and normalized.",
  );

  // Test 8: Reject short passwords during registration.
  const shortPasswordResult =
    registerSchema.safeParse({
      ...validRegistration,
      password: "short",
    });

  assert.equal(
    shortPasswordResult.success,
    false,
  );

  if (shortPasswordResult.success) {
    throw new Error(
      "Short password was accepted.",
    );
  }

  assert.ok(
    shortPasswordResult.error.issues.some(
      (issue) =>
        issue.path[0] === "password" &&
        issue.message === "PASSWORD_TOO_SHORT",
    ),
  );

  console.log(
    "PASS: Short registration password rejected.",
  );

  // Test 9: Reject excessively long passwords.
  const longPasswordResult =
    registerSchema.safeParse({
      ...validRegistration,
      password: "a".repeat(129),
    });

  assert.equal(
    longPasswordResult.success,
    false,
  );

  if (longPasswordResult.success) {
    throw new Error(
      "Excessively long password was accepted.",
    );
  }

  assert.ok(
    longPasswordResult.error.issues.some(
      (issue) =>
        issue.message === "PASSWORD_TOO_LONG",
    ),
  );

  console.log(
    "PASS: Excessively long password rejected.",
  );

  // Test 10: Reject role injection.
  const roleInjectionResult =
    registerSchema.safeParse({
      ...validRegistration,
      role: "ADMIN",
    });

  assert.equal(
    roleInjectionResult.success,
    false,
  );

  if (roleInjectionResult.success) {
    throw new Error(
      "Role injection was accepted.",
    );
  }

  assert.ok(
    roleInjectionResult.error.issues.some(
      (issue) =>
        issue.code === "unrecognized_keys",
    ),
  );

  console.log(
    "PASS: Registration role injection rejected.",
  );

  // Test 11: Preserve password whitespace in validation.
  const whitespaceResult =
    registerSchema.safeParse({
      ...validRegistration,
      password: passwordWithSpaces,
    });

  assert.equal(whitespaceResult.success, true);

  if (!whitespaceResult.success) {
    throw new Error(
      "Password with whitespace was rejected.",
    );
  }

  assert.equal(
    whitespaceResult.data.password,
    passwordWithSpaces,
  );

  console.log(
    "PASS: Password validation preserves whitespace.",
  );

  // Test 12: Accept valid login data.
  const loginResult = loginSchema.safeParse({
    email: "  CUSTOMER@EXAMPLE.COM  ",
    password,
  });

  assert.equal(loginResult.success, true);

  if (!loginResult.success) {
    throw new Error(
      "Valid login was rejected.",
    );
  }

  assert.deepEqual(loginResult.data, {
    email: "customer@example.com",
    password,
  });

  console.log(
    "PASS: Login data validated and normalized.",
  );

  // Test 13: Reject missing login password.
  const missingPasswordResult =
    loginSchema.safeParse({
      email: "customer@example.com",
    });

  assert.equal(
    missingPasswordResult.success,
    false,
  );

  console.log(
    "PASS: Missing login password rejected.",
  );

  // Test 14: Allow legacy passwords at login.
  const legacyPasswordResult =
    loginSchema.safeParse({
      email: "customer@example.com",
      password: "old-password",
    });

  assert.equal(
    legacyPasswordResult.success,
    true,
  );

  console.log(
    "PASS: Login supports existing password policies.",
  );

  console.log(
    "All authentication foundation tests passed.",
  );
}

checkAuthFoundation().catch((error: unknown) => {
  console.error(
    "Authentication foundation tests failed:",
    error,
  );

  process.exitCode = 1;
});