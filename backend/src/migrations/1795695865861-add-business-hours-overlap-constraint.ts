import type {
  MigrationInterface,
  QueryRunner,
} from "typeorm";

export class AddBusinessHoursOverlapConstraint1795695865861
  implements MigrationInterface
{
  public async up(
    queryRunner: QueryRunner,
  ): Promise<void> {
    await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS btree_gist
    `);

    await queryRunner.query(`
      ALTER TABLE "business_hours"
      ADD CONSTRAINT "EXCL_business_hours_no_overlap"
      EXCLUDE USING gist (
        "weekday" WITH =,
        numrange(
          EXTRACT(EPOCH FROM "opens_at"),
          EXTRACT(EPOCH FROM "closes_at"),
          '[)'
        ) WITH &&
      )
      WHERE ("is_active" = true)
    `);
  }

  public async down(
    queryRunner: QueryRunner,
  ): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "business_hours"
      DROP CONSTRAINT "EXCL_business_hours_no_overlap"
    `);
  }
}