import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Fetch data from Yahoo Finance for real index values
    // Symbols: ^GSPC (S&P 500), ^IXIC (NASDAQ), ^DJI (Dow), BTC-USD, GC=F (Gold), CL=F (Oil), ^GSPTSE (TSX), 000001.SS (Shanghai), 399001.SZ (Shenzhen)
    const yahooSymbols = ['^GSPC', '^IXIC', '^DJI', 'BTC-USD', 'GC=F', 'CL=F', '^GSPTSE', '000001.SS', '399001.SZ'];
    const names = ['S&P 500', 'NASDAQ', 'DOW', 'Bitcoin', 'Gold', 'Oil (WTI)', 'S&P/TSX', 'Shanghai', 'Shenzhen'];
    const prefixes = ['', '', '', '$', '$', '$', '', '', ''];
    
    const promises = yahooSymbols.map(async (symbol) => {
      const response = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`
      );
      return response.json();
    });

    const results = await Promise.all(promises);
    console.log('Yahoo Finance results:', JSON.stringify(results));

    const marketData = results.map((data, index) => {
      try {
        const quote = data.chart.result[0];
        const meta = quote.meta;
        const currentPrice = meta.regularMarketPrice || 0;
        const previousClose = meta.chartPreviousClose || meta.previousClose || 0;
        const change = currentPrice - previousClose;
        const changePercent = previousClose !== 0 ? (change / previousClose) * 100 : 0;
        
        console.log(`${names[index]}: price=${currentPrice}, changePercent=${changePercent.toFixed(2)}%`);
        
        // If we got no data, use mock values
        if (currentPrice === 0) {
          const defaultValues = [5825, 18342, 42863, 95000, 2650, 68, 25000, 3300, 11000];
          return {
            name: names[index],
            value: `${prefixes[index]}${defaultValues[index].toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            change: `+0.00%`,
            trend: 'up',
          };
        }
        
        const trend = changePercent >= 0 ? 'up' : 'down';
        
        // Format value with commas and 2 decimal places
        const formattedValue = `${prefixes[index]}${currentPrice.toLocaleString('en-US', { 
          minimumFractionDigits: 2, 
          maximumFractionDigits: 2 
        })}`;
        
        return {
          name: names[index],
          value: formattedValue,
          change: `${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
          trend,
        };
      } catch (error) {
        console.error(`Error processing ${names[index]}:`, error);
        // Return mock data for this symbol
        const defaultValues = [5825, 18342, 42863, 95000, 2650, 68, 25000, 3300, 11000];
        return {
          name: names[index],
          value: `${prefixes[index]}${defaultValues[index].toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          change: `+0.00%`,
          trend: 'up',
        };
      }
    });

    return new Response(
      JSON.stringify(marketData),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );
  } catch (error) {
    console.error('Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
