-- Corpus text already says «سيدنا علي بن أبي طالب»; databases imported before that edit still
-- show «الإمام …». Matches the old spelling only, so a re-run (or a fresh database) changes nothing.
UPDATE "poets"
SET "name_ar" = 'سيدنا علي بن أبي طالب',
    "name_norm" = 'سيدنا علي بن ابي طالب'
WHERE "slug" = 'ali-bin-abi-talib'
  AND "name_ar" = 'الإمام علي بن أبي طالب';
