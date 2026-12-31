-- The application no longer reads or writes these diagnostic/history tables.
-- This migration is intentionally committed only; review and deploy it through
-- the normal migration process (do not run it directly against production here).
DROP TABLE IF EXISTS "provider_sub_transactions";
DROP TABLE IF EXISTS "webhook_events";
DROP TABLE IF EXISTS "product_price_histories";
DROP TYPE IF EXISTS "SubTransactionStatus";
