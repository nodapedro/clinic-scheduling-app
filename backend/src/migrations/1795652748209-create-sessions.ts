import type {
  MigrationInterface,
  QueryRunner,
} from "typeorm";

export class CreateSessions1795652748209
  implements MigrationInterface
{
  name = "CreateSessions1795652748209";

  public async up(
    queryRunner: QueryRunner,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "sessions" (
        "sid" varchar NOT NULL,
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL,

        CONSTRAINT "PK_sessions"
          PRIMARY KEY ("sid")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sessions_expire"
      ON "sessions" ("expire")
    `);
  }

  public async down(
    queryRunner: QueryRunner,
  ): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "public"."IDX_sessions_expire"
    `);

    await queryRunner.query(`
      DROP TABLE "sessions"
    `);
  }
}