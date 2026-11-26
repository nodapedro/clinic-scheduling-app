import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Exclusion,
} from "typeorm";

@Entity({ name: "business_hours" })
@Index("IDX_business_hours_weekday_active", ["weekday", "isActive"])
@Check("CHK_business_hours_valid_weekday", `"weekday" BETWEEN 0 AND 6`)
@Check("CHK_business_hours_valid_period", `"closes_at" > "opens_at"`)
@Exclusion(
  "EXCL_business_hours_no_overlap",
  `USING gist (
    "weekday" WITH =,
    numrange(
      EXTRACT(EPOCH FROM "opens_at"),
      EXTRACT(EPOCH FROM "closes_at"),
      '[)'
    ) WITH &&
  ) WHERE ("is_active" = true)`,
)
export class BusinessHour {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({
    type: "smallint",
  })
  weekday!: number;

  @Column({
    name: "opens_at",
    type: "time",
  })
  opensAt!: string;

  @Column({
    name: "closes_at",
    type: "time",
  })
  closesAt!: string;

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
