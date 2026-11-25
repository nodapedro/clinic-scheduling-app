import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
  Index,
} from "typeorm";

@Entity({ name: "services" })
@Index("IDX_services_is_active", ["isActive"])
@Check(
  "CHK_services_duration_positive",
  `"duration_minutes" > 0`,
)
@Check(
  "CHK_services_price_non_negative",
  `"price" >= 0`,
)
export class Service {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({
    type: "varchar",
    length: 100,
  })
  name!: string;

  @Column({
    type: "text",
    nullable: true,
  })
  description!: string | null;

  @Column({
    name: "duration_minutes",
    type: "integer",
  })
  durationMinutes!: number;

  @Column({
    type: "numeric",
    precision: 10,
    scale: 2,
  })
  price!: string;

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