import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("Fetching exchange rates from ECB...");

    // Fetch rates from European Central Bank
    const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
    
    if (!response.ok) {
      throw new Error(`Failed to fetch rates: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("ECB rates fetched successfully");

    // Extract the rates we need
    const rates = {
      USD: {
        USD: 1,
        CAD: data.rates.CAD || 1.37,
        CNY: data.rates.CNY || 7.24,
      },
      CAD: {
        USD: 1 / (data.rates.CAD || 1.37),
        CAD: 1,
        CNY: (data.rates.CNY || 7.24) / (data.rates.CAD || 1.37),
      },
      CNY: {
        USD: 1 / (data.rates.CNY || 7.24),
        CAD: (data.rates.CAD || 1.37) / (data.rates.CNY || 7.24),
        CNY: 1,
      },
    };

    console.log("Processed rates:", JSON.stringify(rates));

    return new Response(
      JSON.stringify({
        rates,
        lastUpdated: data.date || new Date().toISOString(),
        source: "Exchange Rate API (aggregated from central banks)",
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error("Error fetching exchange rates:", error);
    
    // Fallback to static rates if API fails
    const fallbackRates = {
      USD: { USD: 1, CAD: 1.37, CNY: 7.24 },
      CAD: { USD: 0.73, CAD: 1, CNY: 5.29 },
      CNY: { USD: 0.14, CAD: 0.19, CNY: 1 },
    };

    return new Response(
      JSON.stringify({
        rates: fallbackRates,
        lastUpdated: new Date().toISOString(),
        source: "Fallback rates (API unavailable)",
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
