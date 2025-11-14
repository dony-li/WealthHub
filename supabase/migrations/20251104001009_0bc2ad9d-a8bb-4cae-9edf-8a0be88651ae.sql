-- Add language preference to profiles table
ALTER TABLE public.profiles 
ADD COLUMN language text DEFAULT 'en' NOT NULL;

-- Update existing profiles to have English as default
UPDATE public.profiles 
SET language = 'en' 
WHERE language IS NULL;