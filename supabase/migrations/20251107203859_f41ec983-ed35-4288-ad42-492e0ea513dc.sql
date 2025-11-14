-- Add default_currency field to profiles table
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS default_currency TEXT NOT NULL DEFAULT 'USD'
CHECK (default_currency IN ('USD', 'CAD', 'CNY'));