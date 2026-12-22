import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_blocks_products_look" AS ENUM('cards', 'shelf', 'showcase');
  CREATE TYPE "public"."enum_pages_blocks_products_tone" AS ENUM('page', 'tint', 'highlight');
  CREATE TYPE "public"."enum_posts_blocks_products_look" AS ENUM('cards', 'shelf', 'showcase');
  CREATE TYPE "public"."enum_posts_blocks_products_tone" AS ENUM('page', 'tint', 'highlight');
  CREATE TYPE "public"."enum__posts_v_blocks_products_look" AS ENUM('cards', 'shelf', 'showcase');
  CREATE TYPE "public"."enum__posts_v_blocks_products_tone" AS ENUM('page', 'tint', 'highlight');
  ALTER TYPE "public"."enum_pages_blocks_products_collection" ADD VALUE 'category';
  ALTER TYPE "public"."enum_pages_blocks_products_collection" ADD VALUE 'brand';
  ALTER TYPE "public"."enum_posts_blocks_products_collection" ADD VALUE 'category';
  ALTER TYPE "public"."enum_posts_blocks_products_collection" ADD VALUE 'brand';
  ALTER TYPE "public"."enum__posts_v_blocks_products_collection" ADD VALUE 'category';
  ALTER TYPE "public"."enum__posts_v_blocks_products_collection" ADD VALUE 'brand';
  ALTER TABLE "pages_blocks_products" ADD COLUMN "look" "enum_pages_blocks_products_look" DEFAULT 'cards' NOT NULL;
  ALTER TABLE "pages_blocks_products" ADD COLUMN "tone" "enum_pages_blocks_products_tone" DEFAULT 'page';
  ALTER TABLE "pages_blocks_products" ADD COLUMN "category_id" integer;
  ALTER TABLE "pages_blocks_products" ADD COLUMN "brand_id" integer;
  ALTER TABLE "pages_blocks_products_locales" ADD COLUMN "text" varchar;
  ALTER TABLE "posts_blocks_products" ADD COLUMN "look" "enum_posts_blocks_products_look" DEFAULT 'cards';
  ALTER TABLE "posts_blocks_products" ADD COLUMN "tone" "enum_posts_blocks_products_tone" DEFAULT 'page';
  ALTER TABLE "posts_blocks_products" ADD COLUMN "category_id" integer;
  ALTER TABLE "posts_blocks_products" ADD COLUMN "brand_id" integer;
  ALTER TABLE "posts_blocks_products_locales" ADD COLUMN "text" varchar;
  ALTER TABLE "_posts_v_blocks_products" ADD COLUMN "look" "enum__posts_v_blocks_products_look" DEFAULT 'cards';
  ALTER TABLE "_posts_v_blocks_products" ADD COLUMN "tone" "enum__posts_v_blocks_products_tone" DEFAULT 'page';
  ALTER TABLE "_posts_v_blocks_products" ADD COLUMN "category_id" integer;
  ALTER TABLE "_posts_v_blocks_products" ADD COLUMN "brand_id" integer;
  ALTER TABLE "_posts_v_blocks_products_locales" ADD COLUMN "text" varchar;
  ALTER TABLE "pages_blocks_products" ADD CONSTRAINT "pages_blocks_products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_products" ADD CONSTRAINT "pages_blocks_products_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_products" ADD CONSTRAINT "posts_blocks_products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_products" ADD CONSTRAINT "posts_blocks_products_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_products" ADD CONSTRAINT "_posts_v_blocks_products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_products" ADD CONSTRAINT "_posts_v_blocks_products_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_blocks_products_category_idx" ON "pages_blocks_products" USING btree ("category_id");
  CREATE INDEX "pages_blocks_products_brand_idx" ON "pages_blocks_products" USING btree ("brand_id");
  CREATE INDEX "posts_blocks_products_category_idx" ON "posts_blocks_products" USING btree ("category_id");
  CREATE INDEX "posts_blocks_products_brand_idx" ON "posts_blocks_products" USING btree ("brand_id");
  CREATE INDEX "_posts_v_blocks_products_category_idx" ON "_posts_v_blocks_products" USING btree ("category_id");
  CREATE INDEX "_posts_v_blocks_products_brand_idx" ON "_posts_v_blocks_products" USING btree ("brand_id");`)
}

// The code before this knows neither a category nor a brand in a products block. A page or a post that
// has one stops the way back, for its owner to pick a collection first, and so does a post's draft not
// published yet, which only its latest version holds; the older versions, which nobody can edit, take
// the new arrivals.
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  const { rows } = await db.execute(sql`
   SELECT 1 FROM "pages_blocks_products" WHERE "collection" IN ('category', 'brand')
   UNION ALL
   SELECT 1 FROM "posts_blocks_products" WHERE "collection" IN ('category', 'brand')
   UNION ALL
   SELECT 1 FROM "_posts_v_blocks_products" b JOIN "_posts_v" v ON v."id" = b."_parent_id"
   WHERE v."latest" AND b."collection" IN ('category', 'brand');`)
  if (rows.length > 0)
    throw new Error('A products block shows a category or a brand: pick a collection for it in the admin, then run this again')
  await db.execute(sql`
   UPDATE "_posts_v_blocks_products" SET "collection" = 'new' WHERE "collection" IN ('category', 'brand');
   ALTER TABLE "pages_blocks_products" DROP CONSTRAINT "pages_blocks_products_category_id_categories_id_fk";
  
  ALTER TABLE "pages_blocks_products" DROP CONSTRAINT "pages_blocks_products_brand_id_brands_id_fk";
  
  ALTER TABLE "posts_blocks_products" DROP CONSTRAINT "posts_blocks_products_category_id_categories_id_fk";
  
  ALTER TABLE "posts_blocks_products" DROP CONSTRAINT "posts_blocks_products_brand_id_brands_id_fk";
  
  ALTER TABLE "_posts_v_blocks_products" DROP CONSTRAINT "_posts_v_blocks_products_category_id_categories_id_fk";
  
  ALTER TABLE "_posts_v_blocks_products" DROP CONSTRAINT "_posts_v_blocks_products_brand_id_brands_id_fk";
  
  ALTER TABLE "pages_blocks_products" ALTER COLUMN "collection" SET DATA TYPE text;
  DROP TYPE "public"."enum_pages_blocks_products_collection";
  CREATE TYPE "public"."enum_pages_blocks_products_collection" AS ENUM('new', 'bestsellers', 'sets', 'minis');
  ALTER TABLE "pages_blocks_products" ALTER COLUMN "collection" SET DATA TYPE "public"."enum_pages_blocks_products_collection" USING "collection"::"public"."enum_pages_blocks_products_collection";
  ALTER TABLE "posts_blocks_products" ALTER COLUMN "collection" SET DATA TYPE text;
  DROP TYPE "public"."enum_posts_blocks_products_collection";
  CREATE TYPE "public"."enum_posts_blocks_products_collection" AS ENUM('new', 'bestsellers', 'sets', 'minis');
  ALTER TABLE "posts_blocks_products" ALTER COLUMN "collection" SET DATA TYPE "public"."enum_posts_blocks_products_collection" USING "collection"::"public"."enum_posts_blocks_products_collection";
  ALTER TABLE "_posts_v_blocks_products" ALTER COLUMN "collection" SET DATA TYPE text;
  DROP TYPE "public"."enum__posts_v_blocks_products_collection";
  CREATE TYPE "public"."enum__posts_v_blocks_products_collection" AS ENUM('new', 'bestsellers', 'sets', 'minis');
  ALTER TABLE "_posts_v_blocks_products" ALTER COLUMN "collection" SET DATA TYPE "public"."enum__posts_v_blocks_products_collection" USING "collection"::"public"."enum__posts_v_blocks_products_collection";
  DROP INDEX "pages_blocks_products_category_idx";
  DROP INDEX "pages_blocks_products_brand_idx";
  DROP INDEX "posts_blocks_products_category_idx";
  DROP INDEX "posts_blocks_products_brand_idx";
  DROP INDEX "_posts_v_blocks_products_category_idx";
  DROP INDEX "_posts_v_blocks_products_brand_idx";
  ALTER TABLE "pages_blocks_products" DROP COLUMN "look";
  ALTER TABLE "pages_blocks_products" DROP COLUMN "tone";
  ALTER TABLE "pages_blocks_products" DROP COLUMN "category_id";
  ALTER TABLE "pages_blocks_products" DROP COLUMN "brand_id";
  ALTER TABLE "pages_blocks_products_locales" DROP COLUMN "text";
  ALTER TABLE "posts_blocks_products" DROP COLUMN "look";
  ALTER TABLE "posts_blocks_products" DROP COLUMN "tone";
  ALTER TABLE "posts_blocks_products" DROP COLUMN "category_id";
  ALTER TABLE "posts_blocks_products" DROP COLUMN "brand_id";
  ALTER TABLE "posts_blocks_products_locales" DROP COLUMN "text";
  ALTER TABLE "_posts_v_blocks_products" DROP COLUMN "look";
  ALTER TABLE "_posts_v_blocks_products" DROP COLUMN "tone";
  ALTER TABLE "_posts_v_blocks_products" DROP COLUMN "category_id";
  ALTER TABLE "_posts_v_blocks_products" DROP COLUMN "brand_id";
  ALTER TABLE "_posts_v_blocks_products_locales" DROP COLUMN "text";
  DROP TYPE "public"."enum_pages_blocks_products_look";
  DROP TYPE "public"."enum_pages_blocks_products_tone";
  DROP TYPE "public"."enum_posts_blocks_products_look";
  DROP TYPE "public"."enum_posts_blocks_products_tone";
  DROP TYPE "public"."enum__posts_v_blocks_products_look";
  DROP TYPE "public"."enum__posts_v_blocks_products_tone";`)
}
