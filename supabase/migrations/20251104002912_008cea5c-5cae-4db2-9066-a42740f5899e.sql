-- Create supported cryptocurrencies table
CREATE TABLE IF NOT EXISTS public.supported_cryptos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  blockchain TEXT NOT NULL,
  wallet_address TEXT,
  is_active BOOLEAN DEFAULT false,
  price_usd NUMERIC DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.supported_cryptos ENABLE ROW LEVEL SECURITY;

-- Allow everyone to view active cryptos
CREATE POLICY "Anyone can view active cryptos"
ON public.supported_cryptos
FOR SELECT
USING (true);

-- Only admins can update
CREATE POLICY "Admins can update cryptos"
ON public.supported_cryptos
FOR UPDATE
USING (has_role(auth.uid(), 'admin'));

-- Only admins can insert
CREATE POLICY "Admins can insert cryptos"
ON public.supported_cryptos
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'));

-- Add trigger for updated_at
CREATE TRIGGER update_supported_cryptos_updated_at
BEFORE UPDATE ON public.supported_cryptos
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default cryptocurrencies
INSERT INTO public.supported_cryptos (symbol, name, blockchain, price_usd) VALUES
  ('BTC', 'Bitcoin', 'Bitcoin', 0),
  ('ETH', 'Ethereum', 'Ethereum', 0),
  ('USDT', 'Tether', 'Ethereum (ERC-20)', 0),
  ('BNB', 'Binance Coin', 'Binance Smart Chain', 0)
ON CONFLICT (symbol) DO NOTHING;