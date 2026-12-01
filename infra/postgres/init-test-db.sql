-- Runs once, when the local Postgres volume is first created.
-- A separate database for integration and end-to-end tests, so tests never
-- touch development data.
CREATE DATABASE poetry_test OWNER poetry;
