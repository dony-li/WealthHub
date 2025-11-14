-- Add broker column to accounts table
ALTER TABLE public.accounts
ADD COLUMN broker text NOT NULL DEFAULT 'Unknown';

-- Remove the default after adding the column (so new rows must specify broker)
ALTER TABLE public.accounts
ALTER COLUMN broker DROP DEFAULT;