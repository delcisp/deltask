-- Regras que o schema do Prisma não expressa (docs/database.md §4).

ALTER TABLE "User" ADD CONSTRAINT user_email_lower CHECK ("email" = lower("email"));
ALTER TABLE "User" ADD CONSTRAINT user_due_soon_range CHECK ("dueSoonHours" BETWEEN 1 AND 168);
ALTER TABLE "Task" ADD CONSTRAINT task_title_not_blank CHECK (length(btrim("title")) > 0);
ALTER TABLE "Task" ADD CONSTRAINT task_completed_consistency
  CHECK (("status" = 'COMPLETED') = ("completedAt" IS NOT NULL));

-- Busca sem diferenciar maiúsculas e acentos (RF-TASK-04)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
CREATE INDEX task_search_trgm ON "Task" USING gin
  (f_unaccent(lower("title" || ' ' || coalesce("description", ''))) gin_trgm_ops);

-- Tarefas ativas (ignoram excluídas)
CREATE INDEX task_active_due    ON "Task" ("userId", "dueDate")            WHERE "deletedAt" IS NULL;
CREATE INDEX task_active_kanban ON "Task" ("userId", "status", "position") WHERE "deletedAt" IS NULL;
