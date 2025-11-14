-- Add options and short selling specific columns to transactions table
ALTER TABLE public.transactions 
ADD COLUMN strike_price numeric,
ADD COLUMN expiration_date date,
ADD COLUMN contract_size integer DEFAULT 100,
ADD COLUMN option_premium numeric;

-- Add comments for new columns
COMMENT ON COLUMN public.transactions.type IS 'Transaction type: deposit, withdrawal, transfer, buy, sell, short_sell, cover_short, buy_call, sell_call, buy_put, sell_put';
COMMENT ON COLUMN public.transactions.strike_price IS 'Strike price for options contracts';
COMMENT ON COLUMN public.transactions.expiration_date IS 'Expiration date for options contracts';
COMMENT ON COLUMN public.transactions.contract_size IS 'Number of shares per options contract (typically 100)';
COMMENT ON COLUMN public.transactions.option_premium IS 'Premium paid/received per share for options';