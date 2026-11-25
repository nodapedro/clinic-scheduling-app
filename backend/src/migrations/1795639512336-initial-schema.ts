import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1795639512336 implements MigrationInterface {
    name = 'InitialSchema1795639512336'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "user_accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "full_name" character varying(120) NOT NULL, "email" character varying(255) NOT NULL, "phone" character varying(20) NOT NULL, "password_hash" character varying(255) NOT NULL, "role" character varying(20) NOT NULL DEFAULT 'CUSTOMER', "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_user_accounts_role" CHECK ("role" IN ('CUSTOMER', 'ADMIN')), CONSTRAINT "PK_125e915cf23ad1cfb43815ce59b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_user_accounts_email" ON "user_accounts"  ("email") `);
        await queryRunner.query(`CREATE TABLE "services" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "description" text, "duration_minutes" integer NOT NULL, "price" numeric(10,2) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_services_price_non_negative" CHECK ("price" >= 0), CONSTRAINT "CHK_services_duration_positive" CHECK ("duration_minutes" > 0), CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_services_is_active" ON "services"  ("is_active") `);
        await queryRunner.query(`CREATE TABLE "appointments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "price_snapshot" numeric(10,2) NOT NULL, "duration_snapshot" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "customer_id" uuid NOT NULL, "service_id" uuid NOT NULL, CONSTRAINT "CHK_appointments_status" CHECK ("status" IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')), CONSTRAINT "CHK_appointments_non_negative_price" CHECK ("price_snapshot" >= 0), CONSTRAINT "CHK_appointments_positive_duration" CHECK ("duration_snapshot" > 0), CONSTRAINT "CHK_appointments_valid_interval" CHECK ("starts_at" < "ends_at"), CONSTRAINT "EXCL_appointments_no_overlap" EXCLUDE USING gist (
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED')), CONSTRAINT "PK_4a437a9a27e948726b8bb3e36ad" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_appointments_starts_at" ON "appointments"  ("starts_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_appointments_service" ON "appointments"  ("service_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_appointments_customer" ON "appointments"  ("customer_id") `);
        await queryRunner.query(`CREATE TABLE "blocked_periods" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(100) NOT NULL, "description" text, "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_blocked_periods_valid_period" CHECK ("ends_at" > "starts_at"), CONSTRAINT "PK_dc4f58353bfb9ed812f8ba66327" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_blocked_periods_active_start" ON "blocked_periods"  ("is_active", "starts_at") `);
        await queryRunner.query(`CREATE TABLE "business_hours" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "weekday" smallint NOT NULL, "opens_at" TIME NOT NULL, "closes_at" TIME NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_business_hours_valid_period" CHECK ("closes_at" > "opens_at"), CONSTRAINT "CHK_business_hours_valid_weekday" CHECK ("weekday" BETWEEN 0 AND 6), CONSTRAINT "PK_560a76077605005da835fe505a5" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_business_hours_weekday_active" ON "business_hours"  ("weekday", "is_active") `);
        await queryRunner.query(`ALTER TABLE "appointments" ADD CONSTRAINT "FK_appointments_customer" FOREIGN KEY ("customer_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "appointments" ADD CONSTRAINT "FK_appointments_service" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "appointments" DROP CONSTRAINT "FK_appointments_service"`);
        await queryRunner.query(`ALTER TABLE "appointments" DROP CONSTRAINT "FK_appointments_customer"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_business_hours_weekday_active"`);
        await queryRunner.query(`DROP TABLE "business_hours"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_blocked_periods_active_start"`);
        await queryRunner.query(`DROP TABLE "blocked_periods"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_appointments_customer"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_appointments_service"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_appointments_starts_at"`);
        await queryRunner.query(`DROP TABLE "appointments"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_services_is_active"`);
        await queryRunner.query(`DROP TABLE "services"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_user_accounts_email"`);
        await queryRunner.query(`DROP TABLE "user_accounts"`);
    }

}
