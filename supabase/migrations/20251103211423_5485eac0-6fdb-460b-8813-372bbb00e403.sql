-- Add asset-related columns to transactions table
ALTER TABLE public.transactions 
ADD COLUMN asset_type text,
ADD COLUMN asset_symbol text,
ADD COLUMN quantity numeric,
ADD COLUMN price_per_unit numeric,
ADD COLUMN fees numeric DEFAULT 0;

-- Update the type column to support buy/sell transactions
COMMENT ON COLUMN public.transactions.type IS 'Transaction type: deposit, withdrawal, transfer, buy, sell';
COMMENT ON COLUMN public.transactions.asset_type IS 'Asset type: stock, etf, bond, mutual_fund, crypto, real_estate, commodity, cash';
COMMENT ON COLUMN public.transactions.asset_symbol IS 'Asset symbol or ticker (e.g., AAPL, BTC, VTSAX)';
COMMENT ON COLUMN public.transactions.quantity IS 'Number of units/shares purchased or sold';
COMMENT ON COLUMN public.transactions.price_per_unit IS 'Price per unit at time of transaction';
COMMENT ON COLUMN public.transactions.fees IS 'Transaction fees or commissions';