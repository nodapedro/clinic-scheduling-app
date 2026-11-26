import { randomBytes } from "node:crypto";

import { AppDataSource } from "../config/data-source.js";
import { UserAccount } from "../entities/user-account.entity.js";
import { UserRole } from "../enums/user-role.enum.js";
import { AppError } from "../errors/app-error.js";

import type { PublicUser } from "../types/auth.types.js";

import type {
  RegisterInput,
  LoginInput,
} from "../validators/auth.schema.js";

import {
  hashPassword,
  verifyPassword,
  passwordNeedsRehash,
} from "../utils/password.js";

export class AuthenticationService {
  private dummyPasswordHash?: Promise<string>;

  private get repository() {
    return AppDataSource.getRepository(UserAccount);
  }

  private toPublicUser(user: UserAccount): PublicUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };
  }

  private invalidCredentials(): AppError {
    return new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password.",
    );
  }

  private getDummyPasswordHash(): Promise<string> {
    this.dummyPasswordHash ??= hashPassword(
      randomBytes(32).toString("hex"),
    );

    return this.dummyPasswordHash;
  }

  async register(input: RegisterInput): Promise<PublicUser> {
    const passwordHash = await hashPassword(input.password);

    const user = this.repository.create({
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      passwordHash,
      role: UserRole.CUSTOMER,
      isActive: true,
    });

    const savedUser = await this.repository.save(user);

    return this.toPublicUser(savedUser);
  }

  async authenticate(input: LoginInput): Promise<PublicUser> {
    const dummyHash = await this.getDummyPasswordHash();

    const user = await this.repository
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.email = :email", {
        email: input.email,
      })
      .getOne();

    const passwordHash = user?.passwordHash ?? dummyHash;

    const isPasswordValid = await verifyPassword(
      input.password,
      passwordHash,
    );

    if (!user || !user.isActive || !isPasswordValid) {
      throw this.invalidCredentials();
    }

    if (passwordNeedsRehash(user.passwordHash)) {
      const updatedPasswordHash = await hashPassword(
        input.password,
      );

      await this.repository.update(
        {
          id: user.id,
          passwordHash: user.passwordHash,
          isActive: true,
        },
        {
          passwordHash: updatedPasswordHash,
        },
      );
    }

    return this.toPublicUser(user);
  }

  async getAuthenticatedUser(
    userId: string,
  ): Promise<PublicUser> {
    const user = await this.repository.findOneBy({
      id: userId,
      isActive: true,
    });

    if (!user) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Authentication is required.",
      );
    }

    return this.toPublicUser(user);
  }
}

export const authService = new AuthenticationService();