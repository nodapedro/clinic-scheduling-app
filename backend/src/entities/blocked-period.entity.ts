import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "blocked_periods" })
@Index("IDX_blocked_periods_active_start", ["isActive", "startsAt"])
@Check(
  "CHK_blocked_periods_valid_period",
  `"ends_at" > "starts_at"`,
)
export class BlockedPeriod {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({
    type: "varchar",
    length: 100,
  })
  title!: string;

  @Column({
    type: "text",
    nullable: true,
  })
  description!: string | null;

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
    name: "is_active",
    type: "boolean",
    default: true,
  })
  isActive!: boolean;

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