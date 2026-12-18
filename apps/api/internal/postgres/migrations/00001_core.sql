-- +goose Up
CREATE TABLE installations (credential bytea PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE watchlist (
 credential bytea REFERENCES installations,
 symbol text NOT NULL,
 revision bigint NOT NULL,
 active boolean NOT NULL,
 reference_price_minor bigint NOT NULL,
 added_at timestamptz NOT NULL,
 PRIMARY KEY(credential,symbol)
);
CREATE TABLE simulation (singleton boolean PRIMARY KEY CHECK (singleton), started_at timestamptz NOT NULL);
INSERT INTO simulation VALUES(true, date_trunc('second',now()));
CREATE TABLE bars (symbol text, interval_seconds integer, stamp timestamptz, price_minor integer NOT NULL, PRIMARY KEY(symbol,interval_seconds,stamp));
CREATE TABLE stream_checkpoint (stream text PRIMARY KEY, next_offset text NOT NULL);
-- +goose Down
DROP TABLE stream_checkpoint,bars,simulation,watchlist,installations;
