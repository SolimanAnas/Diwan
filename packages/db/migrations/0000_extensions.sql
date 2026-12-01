-- Trigram matching for Arabic search and recognition candidate retrieval.
-- Requires a UTF-8 database with a non-C LC_CTYPE so Arabic letters count as
-- word characters (see docs/architecture.md, "Search").
CREATE EXTENSION IF NOT EXISTS pg_trgm;
