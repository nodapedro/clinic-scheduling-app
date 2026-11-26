import { AppDataSource } from "../config/data-source.js";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import { adminService } from "../services/admin.service.js";
import { createTerminalPrompt } from "../utils/terminal.js";
import { registerSchema } from "../validators/auth.schema.js";

async function createAdministrator(): Promise<void> {
  console.log("\nAdministrator Setup");
  console.log("-------------------");
  console.log(`Environment: ${env.nodeEnv}`);
  console.log(`Database: ${env.database.name}\n`);

  const terminal = createTerminalPrompt();

  try {
    const fullName = await terminal.ask(
      "Full name: ",
    );

    const email = await terminal.ask(
      "Email: ",
    );

    const phone = await terminal.ask(
      "Phone: ",
    );

    const password = await terminal.askSecret(
      "Password: ",
    );

    const confirmPassword = await terminal.askSecret(
      "Confirm password: ",
    );

    if (password !== confirmPassword) {
      throw new AppError(
        400,
        "PASSWORD_MISMATCH",
        "Passwords do not match.",
      );
    }

    const result = registerSchema.safeParse({
      fullName,
      email,
      phone,
      password,
    });

    if (!result.success) {
      console.error("\nInvalid administrator data.");

      for (const issue of result.error.issues) {
        const field = issue.path.join(".");

        console.error(
          `- ${field}: ${issue.message}`,
        );
      }

      process.exitCode = 1;

      return;
    }

    const confirmation = await terminal.ask(
      "\nCreate administrator account? [y/N]: ",
    );

    if (
      confirmation.trim().toLowerCase() !== "y"
    ) {
      console.log(
        "\nAdministrator creation cancelled.",
      );

      return;
    }

    await AppDataSource.initialize();

    const administrator =
      await adminService.createAdministrator(
        result.data,
      );

    console.log(
      "\nAdministrator successfully created.",
    );

    console.log(`ID: ${administrator.id}`);
    console.log(`Name: ${administrator.fullName}`);
    console.log(`Email: ${administrator.email}`);
    console.log(`Role: ${administrator.role}`);
  } finally {
    terminal.close();

    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

createAdministrator().catch(
  (error: unknown) => {
    if (error instanceof AppError) {
      console.error(`\n${error.code}: ${error.message}`);
    } else if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      console.log(
        "\nAdministrator creation cancelled.",
      );
    } else {
      console.error(
        "\nAdministrator creation failed.",
      );

      if (error instanceof Error) {
        console.error(
          "Error type:",
          error.name,
        );
      }
    }

    process.exitCode = 1;
  },
);