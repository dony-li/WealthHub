import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import StatsCard from "@/components/StatsCard";
import { TrendingUp, DollarSign, Activity, Wallet, Clock, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { CONVERSION_RATES, CURRENCY_SYMBOLS } from "@/lib/currency";

interface MarketData {
  name: string;
  value: string;
  change: string;
  trend: "up" | "down";
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t, formatAmount, convertAmount } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [marketData, setMarketData] = useState<MarketData[]>([
    { name: "S&P 500", value: "...", change: "+0.0%", trend: "up" },
    { name: "NASDAQ", value: "...", change: "+0.0%", trend: "up" },
    { name: "DOW", value: "...", change: "+0.0%", trend: "up" },
  ]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [monthlyReturn, setMonthlyReturn] = useState(0);
  const [activeAccounts, setActiveAccounts] = useState(0);
  const [totalInvested, setTotalInvested] = useState(0);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);
  const [isTrialActive, setIsTrialActive] = useState(false);
  const [exchangeRates, setExchangeRates] = useState(CONVERSION_RATES);
  const [ratesLastUpdated, setRatesLastUpdated] = useState<string>("");
  const [ratesSource, setRatesSource] = useState<string>("");

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
      }
      setLoading(false);
    };
    checkAuth();
  }, [navigate]);

  useEffect(() => {
    const fetchUserStats = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Fetch trial status
        const { data: subscription } = await supabase
          .from('subscriptions')
          .select('expires_at, status, plan')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .eq('plan', 'pro')
          .maybeSingle();

        if (subscription && subscription.expires_at) {
          const expiresAt = new Date(subscription.expires_at);
          const now = new Date();
          const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          
          if (daysLeft > 0) {
            setTrialDaysLeft(daysLeft);
            setIsTrialActive(true);
          }
        }

        // Fetch accounts with currency
        const { data: accounts, error: accountsError } = await supabase
          .from('accounts')
          .select('id, balance, currency')
          .eq('user_id', user.id);

        if (accountsError) throw accountsError;

        if (accounts) {
          const balance = accounts.reduce((sum, acc) => {
            const accCurrency = (acc.currency || 'USD') as import("@/lib/currency").Currency;
            return sum + convertAmount(Number(acc.balance || 0), accCurrency);
          }, 0);
          setTotalBalance(balance);
          setActiveAccounts(accounts.length);
        }

        // Fetch transactions for the current month
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

        const { data: currentMonthTx } = await supabase
          .from('transactions')
          .select('amount, type')
          .eq('user_id', user.id)
          .gte('transaction_date', startOfMonth.toISOString());

        const { data: lastMonthTx } = await supabase
          .from('transactions')
          .select('amount, type')
          .eq('user_id', user.id)
          .gte('transaction_date', startOfLastMonth.toISOString())
          .lt('transaction_date', startOfMonth.toISOString());

        // Calculate returns
        const currentProfit = currentMonthTx?.reduce((sum, tx) => 
          sum + (tx.type === 'buy' ? -Number(tx.amount) : Number(tx.amount)), 0) || 0;
        const lastProfit = lastMonthTx?.reduce((sum, tx) => 
          sum + (tx.type === 'buy' ? -Number(tx.amount) : Number(tx.amount)), 0) || 0;

        if (lastProfit !== 0) {
          const returnPercent = ((currentProfit - lastProfit) / Math.abs(lastProfit)) * 100;
          setMonthlyReturn(returnPercent);
        }

        // Calculate total invested with currency conversion
        const { data: allTx } = await supabase
          .from('transactions')
          .select('amount, type, account_id')
          .eq('user_id', user.id)
          .eq('type', 'buy');

        const invested = allTx?.reduce((sum, tx) => {
          const account = accounts?.find(acc => acc.id === tx.account_id);
          const accCurrency = (account?.currency || 'USD') as import("@/lib/currency").Currency;
          return sum + convertAmount(Number(tx.amount), accCurrency);
        }, 0) || 0;
        setTotalInvested(invested);

      } catch (error) {
        console.error('Error fetching user stats:', error);
      }
    };

    fetchUserStats();
  }, [convertAmount]);

  useEffect(() => {
    const fetchMarketData = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('get-market-data');
        
        if (error) throw error;
        
        if (data) {
          setMarketData(data);
        }
      } catch (error) {
        console.error('Error fetching market data:', error);
        toast({
          title: t.common.error,
          description: t.dashboard.errors.marketDataFetch,
          variant: "destructive",
        });
      }
    };

    fetchMarketData();
    // Refresh every 60 seconds
    const interval = setInterval(fetchMarketData, 60000);

    return () => clearInterval(interval);
  }, [toast, t]);

  useEffect(() => {
    const fetchExchangeRates = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('get-exchange-rates');
        
        if (error) throw error;
        
        if (data) {
          setExchangeRates(data.rates);
          setRatesLastUpdated(data.lastUpdated);
          setRatesSource(data.source);
        }
      } catch (error) {
        console.error('Error fetching exchange rates:', error);
        // Keep using default rates on error
      }
    };

    fetchExchangeRates();
    // Refresh exchange rates every hour
    const interval = setInterval(fetchExchangeRates, 3600000);

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">{t.dashboard.title}</h1>

        {/* Trial Status Banner */}
        {isTrialActive && trialDaysLeft !== null && (
          <Alert className="mb-6 border-primary">
            <Clock className="h-4 w-4" />
            <AlertTitle>{t.dashboard.trialActive}</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>
                {t.dashboard.trialDaysLeft} <strong>{trialDaysLeft} {trialDaysLeft === 1 ? t.dashboard.daysLeft : t.dashboard.daysLeftPlural}</strong> {t.dashboard.leftInTrial}{' '}
                {t.dashboard.allProFeatures}
              </span>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => navigate('/subscription')}
              >
                {t.dashboard.upgradeNow}
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Stats Overview */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatsCard
            title={t.dashboard.totalBalance}
            value={formatAmount(totalBalance)}
            icon={Wallet}
          />
          <StatsCard
            title={t.dashboard.monthlyReturn}
            value={`${monthlyReturn >= 0 ? '+' : ''}${monthlyReturn.toFixed(2)}%`}
            change={`${monthlyReturn >= 0 ? '+' : ''}${monthlyReturn.toFixed(2)}% ${t.dashboard.fromLastMonth}`}
            icon={TrendingUp}
            trend={monthlyReturn >= 0 ? "up" : "down"}
          />
          <StatsCard
            title={t.dashboard.activeAccounts}
            value={activeAccounts.toString()}
            icon={Activity}
          />
          <StatsCard
            title={t.dashboard.totalInvested}
            value={formatAmount(totalInvested)}
            icon={DollarSign}
          />
        </div>

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {/* Market Overview */}
          <Card>
            <CardHeader>
              <CardTitle>{t.dashboard.marketOverview}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {marketData.map((market) => (
                  <div key={market.name} className="flex items-center justify-between">
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground">{market.name}</p>
                      <p className="text-lg font-bold">{market.value}</p>
                      <p
                        className={`text-xs ${
                          market.trend === "up" ? "text-success" : "text-destructive"
                        }`}
                      >
                        {market.change}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Currency Conversion Rates */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="h-5 w-5" />
                Currency Conversion Rates
              </CardTitle>
              <CardDescription>
                {ratesSource || "Live exchange rates from central banks"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {Object.keys(exchangeRates).map((fromCurr) => (
                  <div key={fromCurr}>
                    <p className="text-sm font-semibold text-foreground mb-2">
                      {CURRENCY_SYMBOLS[fromCurr as keyof typeof CURRENCY_SYMBOLS]} {fromCurr}
                    </p>
                    <div className="grid grid-cols-2 gap-2 ml-4">
                      {Object.entries(exchangeRates[fromCurr as keyof typeof exchangeRates]).map(([toCurr, rate]) => {
                        if (fromCurr === toCurr) return null;
                        return (
                          <div key={toCurr} className="text-xs text-muted-foreground">
                            → {CURRENCY_SYMBOLS[toCurr as keyof typeof CURRENCY_SYMBOLS]} {toCurr}: {rate.toFixed(4)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {ratesLastUpdated && (
                <p className="text-xs text-muted-foreground mt-4">
                  Last updated: {new Date(ratesLastUpdated).toLocaleString()}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
