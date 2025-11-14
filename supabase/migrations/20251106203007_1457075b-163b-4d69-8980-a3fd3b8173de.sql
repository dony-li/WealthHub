-- Fix search_path for handle_new_user function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert profile
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name');
  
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
$$;

-- Fix search_path for handle_updated_at function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;