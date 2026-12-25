ALTER TABLE "operation_analyses" ADD COLUMN IF NOT EXISTS "reaction" text;--> statement-breakpoint
ALTER TABLE "operation_analyses" ADD COLUMN IF NOT EXISTS "also_reactions" jsonb;--> statement-breakpoint
ALTER TABLE "operation_analyses" ADD COLUMN IF NOT EXISTS "aspect" text;--> statement-breakpoint
ALTER TABLE "operation_analyses" ADD COLUMN IF NOT EXISTS "emotion" text;