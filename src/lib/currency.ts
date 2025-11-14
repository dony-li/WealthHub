export type Currency = 'USD' | 'CAD' | 'CNY';

export const CURRENCIES: Currency[] = ['USD', 'CAD', 'CNY'];

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  USD: '$',
  CAD: 'C$',
  CNY: '¥',
};

export const CURRENCY_NAMES: Record<Currency, string> = {
  USD: 'US Dollar',
  CAD: 'Canadian Dollar',
  CNY: 'Chinese Yuan',
};

// Simplified conversion rates (in production, use a real-time API)
export const CONVERSION_RATES: Record<Currency, Record<Currency, number>> = {
  USD: { USD: 1, CAD: 1.37, CNY: 7.24 },
  CAD: { USD: 0.73, CAD: 1, CNY: 5.29 },
  CNY: { USD: 0.14, CAD: 0.19, CNY: 1 },
};

export const formatCurrency = (amount: number, currency: Currency): string => {
  const symbol = CURRENCY_SYMBOLS[currency];
  
  // Chinese yuan uses different formatting
  if (currency === 'CNY') {
    return `${symbol}${amount.toLocaleString('zh-CN', { 
      minimumFractionDigits: 2, 
      maximumFractionDigits: 2 
    })}`;
  }
  
  return `${symbol}${amount.toLocaleString('en-US', { 
    minimumFractionDigits: 2, 
    maximumFractionDigits: 2 
  })}`;
};

export const convertCurrency = (
  amount: number, 
  fromCurrency: Currency, 
  toCurrency: Currency
): number => {
  if (fromCurrency === toCurrency) return amount;
  return amount * CONVERSION_RATES[fromCurrency][toCurrency];
};
