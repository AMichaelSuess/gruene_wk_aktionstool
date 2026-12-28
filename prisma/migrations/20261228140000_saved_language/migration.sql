-- The language of a person and of a signup. Existing rows stay empty: they
-- follow the default language of the chapter.
ALTER TABLE "users" ADD COLUMN "locale" "Language";
ALTER TABLE "signups" ADD COLUMN "locale" "Language";
