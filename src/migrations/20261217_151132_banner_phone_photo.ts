import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_hero_locales" ALTER COLUMN "title" DROP NOT NULL;
  ALTER TABLE "pages_blocks_hero" ADD COLUMN "mobile_image_id" integer;
  ALTER TABLE "posts_blocks_hero" ADD COLUMN "mobile_image_id" integer;
  ALTER TABLE "_posts_v_blocks_hero" ADD COLUMN "mobile_image_id" integer;
  ALTER TABLE "pages_blocks_hero" ADD CONSTRAINT "pages_blocks_hero_mobile_image_id_media_id_fk" FOREIGN KEY ("mobile_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_hero" ADD CONSTRAINT "posts_blocks_hero_mobile_image_id_media_id_fk" FOREIGN KEY ("mobile_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_hero" ADD CONSTRAINT "_posts_v_blocks_hero_mobile_image_id_media_id_fk" FOREIGN KEY ("mobile_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_blocks_hero_mobile_image_idx" ON "pages_blocks_hero" USING btree ("mobile_image_id");
  CREATE INDEX "posts_blocks_hero_mobile_image_idx" ON "posts_blocks_hero" USING btree ("mobile_image_id");
  CREATE INDEX "_posts_v_blocks_hero_mobile_image_idx" ON "_posts_v_blocks_hero" USING btree ("mobile_image_id");`)
}

// A banner saved without a title (a finished picture) takes an empty one back, or the NOT NULL fails.
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_hero" DROP CONSTRAINT "pages_blocks_hero_mobile_image_id_media_id_fk";
  
  ALTER TABLE "posts_blocks_hero" DROP CONSTRAINT "posts_blocks_hero_mobile_image_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_hero" DROP CONSTRAINT "_posts_v_blocks_hero_mobile_image_id_media_id_fk";
  
  DROP INDEX "pages_blocks_hero_mobile_image_idx";
  DROP INDEX "posts_blocks_hero_mobile_image_idx";
  DROP INDEX "_posts_v_blocks_hero_mobile_image_idx";
  UPDATE "pages_blocks_hero_locales" SET "title" = '' WHERE "title" IS NULL;
  ALTER TABLE "pages_blocks_hero_locales" ALTER COLUMN "title" SET NOT NULL;
  ALTER TABLE "pages_blocks_hero" DROP COLUMN "mobile_image_id";
  ALTER TABLE "posts_blocks_hero" DROP COLUMN "mobile_image_id";
  ALTER TABLE "_posts_v_blocks_hero" DROP COLUMN "mobile_image_id";`)
}
