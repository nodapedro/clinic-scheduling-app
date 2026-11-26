import type { UserRole } from "../enums/user-role.enum.js";

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
}