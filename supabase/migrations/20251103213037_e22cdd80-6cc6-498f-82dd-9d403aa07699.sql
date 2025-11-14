-- Drop existing constraint first
ALTER TABLE public.accounts
DROP CONSTRAINT IF EXISTS accounts_account_type_check;

-- Update existing account types to match new schema
UPDATE public.accounts
SET account_type = 'brokerage'
WHERE account_type NOT IN ('cash', 'margin', 'ira', 'roth_ira', '401k', 'brokerage', 'checking', 'savings');

-- Add check constraint for account types
ALTER TABLE public.accounts
ADD CONSTRAINT accounts_account_type_check 
CHECK (account_type IN ('cash', 'margin', 'ira', 'roth_ira', '401k', 'brokerage', 'checking', 'savings'));

-- Create function to calculate account balance from transactions
CREATE OR REPLACE FUNCTION public.calculate_account_balance(account_uuid uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total_balance numeric := 0;
BEGIN
  SELECT COALESCE(SUM(
    CASE 
      WHEN type IN ('deposit', 'sell', 'sell_call', 'sell_put', 'cover_short') THEN amount
      WHEN type IN ('withdrawal', 'buy', 'buy_call', 'buy_put', 'short_sell') THEN -amount
      WHEN type = 'transfer' THEN 0
      ELSE 0
    END
  ), 0) INTO total_balance
  FROM public.transactions
  WHERE account_id = account_uuid;
  
  total_balance := total_balance - COALESCE((
    SELECT SUM(fees)
    FROM public.transactions
    WHERE account_id = account_uuid AND fees IS NOT NULL
  ), 0);
  
  RETURN total_balance;
END;
$$;

-- Create trigger function
CREATE OR REPLACE FUNCTION public.update_account_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.accounts
    SET balance = calculate_account_balance(OLD.account_id),
        updated_at = now()
    WHERE id = OLD.account_id;
    RETURN OLD;
  ELSE
    UPDATE public.accounts
    SET balance = calculate_account_balance(NEW.account_id),
        updated_at = now()
    WHERE id = NEW.account_id;
    RETURN NEW;
  END IF;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS update_account_balance_trigger ON public.transactions;

CREATE TRIGGER update_account_balance_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.update_account_balance();