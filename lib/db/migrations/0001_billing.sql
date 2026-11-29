CREATE TABLE "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"item" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"amount_jod" numeric(14, 3) NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"card_brand" text,
	"card_last4" varchar(4),
	"reference" text NOT NULL,
	"otp_attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"item" text NOT NULL,
	"included" boolean NOT NULL,
	"payment_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "plan" SET DEFAULT 'micro';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "subscription_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "renewal_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "saved_card_brand" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "saved_card_last4" varchar(4);--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_user_idx" ON "payments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_reference_idx" ON "payments" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "usage_events_user_idx" ON "usage_events" USING btree ("user_id","kind","created_at");--> statement-breakpoint
-- Data: map the old plans ('free' | 'premium') to the size-class plans.
-- premium → the paid plan for the business size (medium → Medium, otherwise Small), active for one month.
-- free → the plan for the business size (micro if unknown), no subscription.
UPDATE "users" u SET
  "plan" = CASE
    WHEN u."plan" = 'premium' THEN CASE WHEN bp."size_category" = 'medium' THEN 'medium' ELSE 'small' END
    ELSE CASE WHEN bp."size_category" IN ('small', 'medium') THEN bp."size_category" ELSE 'micro' END
  END,
  "subscription_status" = CASE WHEN u."plan" = 'premium' THEN 'active' ELSE 'none' END,
  "renewal_date" = CASE WHEN u."plan" = 'premium' THEN now() + interval '1 month' ELSE NULL END
FROM (SELECT u2."id", p."size_category" FROM "users" u2 LEFT JOIN "business_profiles" p ON p."user_id" = u2."id") bp
WHERE bp."id" = u."id" AND u."plan" IN ('free', 'premium');
