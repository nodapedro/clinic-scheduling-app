import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

import { UserRole } from "../enums/user-role.enum.js";
import { Appointment } from "./appointment.entity.js";

@Entity({ name: "user_accounts" })
@Index("UQ_user_accounts_email", ["email"], { unique: true })
@Check(
  "CHK_user_accounts_role",
  `"role" IN ('CUSTOMER', 'ADMIN')`,
)
export class UserAccount {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({
    name: "full_name",
    type: "varchar",
    length: 120,
  })
  fullName!: string;

  @Column({
    type: "varchar",
    length: 255,
  })
  email!: string;

  @Column({
    type: "varchar",
    length: 20,
  })
  phone!: string;

  @Column({
    name: "password_hash",
    type: "varchar",
    length: 255,
    select: false,
  })
  passwordHash!: string;

  @Column({
    type: "varchar",
    length: 20,
    default: UserRole.CUSTOMER,
  })
  role!: UserRole;

  @Column({
    name: "is_active",
    type: "boolean",
    default: true,
  })
  isActive!: boolean;

  @OneToMany(
    () => Appointment,
    (appointment) => appointment.customer,
  )
  appointments!: Appointment[];

  @CreateDateColumn({
    name: "created_at",
    type: "timestamptz",
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: "updated_at",
    type: "timestamptz",
  })
  updatedAt!: Date;
}