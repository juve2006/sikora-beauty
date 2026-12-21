import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_colours" ADD COLUMN "shelf" varchar;
  ALTER TABLE "site_colours" ADD COLUMN "highlight" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_colours" DROP COLUMN "shelf";
  ALTER TABLE "site_colours" DROP COLUMN "highlight";`)
}
