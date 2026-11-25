import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  RelationId,
  Index,
  Check,
  Exclusion,
} from "typeorm";

import { UserAccount } from "./user-account.entity.js";
import { Service } from "./service.entity.js";
import { AppointmentStatus } from "../enums/appointment-status.enum.js";

@Entity({ name: "appointments" })
@Index("IDX_appointments_customer", ["customer"])
@Index("IDX_appointments_service", ["service"])
@Index("IDX_appointments_starts_at", ["startsAt"])
@Check(
  "CHK_appointments_valid_interval",
  `"starts_at" < "ends_at"`,
)
@Check(
  "CHK_appointments_positive_duration",
  `"duration_snapshot" > 0`,
)
@Check(
  "CHK_appointments_non_negative_price",
  `"price_snapshot" >= 0`,
)
@Check(
  "CHK_appointments_status",
  `"status" IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')`,
)
@Exclusion(
  "EXCL_appointments_no_overlap",
  `USING gist (
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED'))`,
)
export class Appointment {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(
    () => UserAccount,
    (customer) => customer.appointments,
    {
      nullable: false,
      onDelete: "RESTRICT",
    },
  )
  @JoinColumn({
    name: "customer_id",
    foreignKeyConstraintName: "FK_appointments_customer",
  })
  customer!: UserAccount;

  @RelationId((appointment: Appointment) => appointment.customer)
  customerId!: string;

  @ManyToOne(
    () => Service,
    (service) => service.appointments,
    {
      nullable: false,
      onDelete: "RESTRICT",
    },
  )
  @JoinColumn({
    name: "service_id",
    foreignKeyConstraintName: "FK_appointments_service",
  })
  service!: Service;

  @RelationId((appointment: Appointment) => appointment.service)
  serviceId!: string;

  @Column({
    name: "starts_at",
    type: "timestamptz",
  })
  startsAt!: Date;

  @Column({
    name: "ends_at",
    type: "timestamptz",
  })
  endsAt!: Date;

  @Column({
    type: "varchar",
    length: 20,
    default: AppointmentStatus.PENDING,
  })
  status!: AppointmentStatus;

  @Column({
    name: "price_snapshot",
    type: "numeric",
    precision: 10,
    scale: 2,
  })
  priceSnapshot!: string;

  @Column({
    name: "duration_snapshot",
    type: "integer",
  })
  durationSnapshot!: number;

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