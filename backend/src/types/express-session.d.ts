import "express-session";

import type { UserRole } from "../enums/user-role.enum.js";

declare module "express-session" {
  interface SessionData {
    user?: {
      id: string;
      role: UserRole;
    };

    authenticatedAt?: number;

    csrfToken?: string;
  }
}