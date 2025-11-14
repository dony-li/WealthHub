-- Drop the old check constraint on transaction type
ALTER TABLE public.transactions 
DROP CONSTRAINT IF EXISTS transactions_type_check;

-- Add new check constraint with all transaction types including short selling and options
ALTER TABLE public.transactions
ADD CONSTRAINT transactions_type_check 
CHECK (type IN ('deposit', 'withdrawal', 'transfer', 'buy', 'sell', 'short_sell', 'cover_short', 'buy_call', 'sell_call', 'buy_put', 'sell_put'));