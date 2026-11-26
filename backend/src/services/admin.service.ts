import { QueryFailedError } from "typeorm";

import { AppDataSource } from "../config/data-source.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";
import { AppError } from "../errors/app-error.js";
import { hashPassword } from "../utils/password.js";

import type { PublicUser } from "../types/auth.types.js";
import type { RegisterInput } from "../validators/auth.schema.js";

export class AdministratorService {
  async createAdministrator(
    input: RegisterInput,
  ): Promise<PublicUser> {
    try {
      return await AppDataSource.transaction(
        async (manager) => {
          // Serialize concurrent administrator creation attempts.
          await manager.query(
            "SELECT pg_advisory_xact_lock($1, $2)",
            [7307, 1],
          );

          const repository =
            manager.getRepository(UserAccount);

          const existingAdministrator =
            await repository.findOneBy({
              role: UserRole.ADMIN,
            });

          if (existingAdministrator) {
            throw new AppError(
              409,
              "ADMIN_ALREADY_EXISTS",
              "An administrator account already exists.",
            );
          }

          const existingUser =
            await repository.findOneBy({
              email: input.email,
            });

          if (existingUser) {
            throw new AppError(
              409,
              "EMAIL_ALREADY_EXISTS",
              "An account with this email already exists.",
            );
          }

          const passwordHash = await hashPassword(
            input.password,
          );

          const administrator = repository.create({
            fullName: input.fullName,
            email: input.email,
            phone: input.phone,
            passwordHash,
            role: UserRole.ADMIN,
            isActive: true,
          });

          const savedUser =
            await repository.save(administrator);

          return {
            id: savedUser.id,
            fullName: savedUser.fullName,
            email: savedUser.email,
            phone: savedUser.phone,
            role: savedUser.role,
          };
        },
      );
    } catch (error: unknown) {
      if (error instanceof QueryFailedError) {
        const databaseError = error.driverError as {
          code?: string;
          constraint?: string;
        };

        if (
          databaseError.code === "23505" &&
          databaseError.constraint === "UQ_user_accounts_email"
        ) {
          throw new AppError(
            409,
            "EMAIL_ALREADY_EXISTS",
            "An account with this email already exists.",
          );
        }
      }

      throw error;
    }
  }
}

export const adminService = new AdministratorService();