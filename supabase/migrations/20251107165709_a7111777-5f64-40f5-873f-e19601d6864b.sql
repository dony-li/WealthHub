-- Add email column to profiles table
ALTER TABLE public.profiles ADD COLUMN email text;

-- Update existing profiles with emails from auth.users
UPDATE public.profiles 
SET email = auth.users.email
FROM auth.users
WHERE profiles.id = auth.users.id;

-- Update the handle_new_user function to include email
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  -- Insert profile with email
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email);
  
  -- Create trial subscription (14 days)
  INSERT INTO public.subscriptions (
    user_id,
    plan,
    status,
    started_at,
    expires_at
  ) VALUES (
    NEW.id,
    'pro',
    'active',
    now(),
    now() + interval '14 days'
  );
  
  -- Grant pro role for trial period
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'pro');
  
  -- Also grant free role (for when trial expires)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'free');
  
  RETURN NEW;
END;
$function$;