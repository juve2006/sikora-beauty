import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "pages_blocks_skin_type" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_skin_type_locales" (
  	"title" varchar NOT NULL,
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "posts_blocks_skin_type" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"block_name" varchar
  );
  
  CREATE TABLE "posts_blocks_skin_type_locales" (
  	"title" varchar,
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_posts_v_blocks_skin_type" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_posts_v_blocks_skin_type_locales" (
  	"title" varchar,
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "pages_blocks_skin_type" ADD CONSTRAINT "pages_blocks_skin_type_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_skin_type_locales" ADD CONSTRAINT "pages_blocks_skin_type_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_skin_type"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "posts_blocks_skin_type" ADD CONSTRAINT "posts_blocks_skin_type_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "posts_blocks_skin_type_locales" ADD CONSTRAINT "posts_blocks_skin_type_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."posts_blocks_skin_type"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_skin_type" ADD CONSTRAINT "_posts_v_blocks_skin_type_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_posts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_skin_type_locales" ADD CONSTRAINT "_posts_v_blocks_skin_type_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_posts_v_blocks_skin_type"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_skin_type_order_idx" ON "pages_blocks_skin_type" USING btree ("_order");
  CREATE INDEX "pages_blocks_skin_type_parent_id_idx" ON "pages_blocks_skin_type" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_skin_type_path_idx" ON "pages_blocks_skin_type" USING btree ("_path");
  CREATE UNIQUE INDEX "pages_blocks_skin_type_locales_locale_parent_id_unique" ON "pages_blocks_skin_type_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "pages_blocks_skin_type_locales_parent_id_idx" ON "pages_blocks_skin_type_locales" USING btree ("_parent_id");
  CREATE INDEX "posts_blocks_skin_type_order_idx" ON "posts_blocks_skin_type" USING btree ("_order");
  CREATE INDEX "posts_blocks_skin_type_parent_id_idx" ON "posts_blocks_skin_type" USING btree ("_parent_id");
  CREATE INDEX "posts_blocks_skin_type_path_idx" ON "posts_blocks_skin_type" USING btree ("_path");
  CREATE UNIQUE INDEX "posts_blocks_skin_type_locales_locale_parent_id_unique" ON "posts_blocks_skin_type_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "posts_blocks_skin_type_locales_parent_id_idx" ON "posts_blocks_skin_type_locales" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_blocks_skin_type_order_idx" ON "_posts_v_blocks_skin_type" USING btree ("_order");
  CREATE INDEX "_posts_v_blocks_skin_type_parent_id_idx" ON "_posts_v_blocks_skin_type" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_blocks_skin_type_path_idx" ON "_posts_v_blocks_skin_type" USING btree ("_path");
  CREATE UNIQUE INDEX "_posts_v_blocks_skin_type_locales_locale_parent_id_unique" ON "_posts_v_blocks_skin_type_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_posts_v_blocks_skin_type_locales_parent_id_idx" ON "_posts_v_blocks_skin_type_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "pages_blocks_skin_type" CASCADE;
  DROP TABLE "pages_blocks_skin_type_locales" CASCADE;
  DROP TABLE "posts_blocks_skin_type" CASCADE;
  DROP TABLE "posts_blocks_skin_type_locales" CASCADE;
  DROP TABLE "_posts_v_blocks_skin_type" CASCADE;
  DROP TABLE "_posts_v_blocks_skin_type_locales" CASCADE;`)
}
