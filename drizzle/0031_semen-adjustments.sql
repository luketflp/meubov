CREATE TABLE "semen_adjustments" (
	"id" text PRIMARY KEY NOT NULL,
	"bull_id" text NOT NULL,
	"date" date NOT NULL,
	"delta" integer NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "semen_adjustments_delta_not_zero" CHECK ("semen_adjustments"."delta" <> 0)
);
--> statement-breakpoint
ALTER TABLE "semen_adjustments" ADD CONSTRAINT "semen_adjustments_bull_id_semen_bulls_id_fk" FOREIGN KEY ("bull_id") REFERENCES "public"."semen_bulls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "semen_adjustments_bull_id_idx" ON "semen_adjustments" USING btree ("bull_id");