import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { TrendingUp, TrendingDown, DollarSign, PieChart } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency, Currency } from "@/lib/currency";

interface Transaction {
  id: string;
  type: string;
  amount: number;
  transaction_date: string;
  account_id: string;
  asset_symbol?: string;
  asset_type?: string;
  quantity?: number;
  price_per_unit?: number;
  fees?: number;
  strike_price?: number;
  expiration_date?: string;
  contract_size?: number;
}

interface Account {
  id: string;
  name: string;
  balance: number;
  currency?: string;
}

interface PortfolioData {
  date: string;
  value: number;
}

interface Holding {
  symbol: string;
  quantity: number;
  avgPrice: number;
  currentValue: number;
  currency: string;
}

const Portfolio = () => {
  const navigate = useNavigate();
  const { t, formatAmount, convertAmount, currency } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [portfolioData, setPortfolioData] = useState<PortfolioData[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [totalValue, setTotalValue] = useState(0);
  const [totalGain, setTotalGain] = useState(0);
  const [gainPercent, setGainPercent] = useState(0);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      await fetchData();
    };
    checkAuth();
  }, [navigate, currency]);

  const fetchData = async () => {
    const [accountsRes, transactionsRes] = await Promise.all([
      supabase.from("accounts").select("*"),
      supabase.from("transactions").select("*").order("transaction_date", { ascending: true })
    ]);

    if (accountsRes.data) setAccounts(accountsRes.data);
    if (transactionsRes.data) {
      setTransactions(transactionsRes.data);
      calculatePortfolioGrowth(transactionsRes.data, accountsRes.data || []);
      const calculatedHoldings = calculateHoldings(transactionsRes.data, accountsRes.data || []);
      setHoldings(calculatedHoldings);
    }
    setLoading(false);
  };

  const calculatePortfolioGrowth = (txns: Transaction[], accts: Account[]) => {
    const dataPoints: PortfolioData[] = [];
    let runningBalance = 0;
    let totalDeposited = 0;

    // Create account lookup map
    const accountMap = new Map(accts.map(acc => [acc.id, acc]));

    // Group transactions by date
    const txnsByDate = new Map<string, Transaction[]>();
    txns.forEach(txn => {
      const date = new Date(txn.transaction_date).toISOString().split('T')[0];
      if (!txnsByDate.has(date)) {
        txnsByDate.set(date, []);
      }
      txnsByDate.get(date)?.push(txn);
    });

    // Calculate running balance over time
    const sortedDates = Array.from(txnsByDate.keys()).sort();
    
    sortedDates.forEach(date => {
      const dayTxns = txnsByDate.get(date) || [];
      dayTxns.forEach(txn => {
        const account = accountMap.get(txn.account_id);
        const accountCurrency = (account?.currency || 'USD') as import("@/lib/currency").Currency;
        const convertedAmount = convertAmount(txn.amount, accountCurrency);

        if (txn.type === 'deposit') {
          runningBalance += convertedAmount;
          totalDeposited += convertedAmount;
        } else if (txn.type === 'withdrawal') {
          runningBalance -= convertedAmount;
        } else if (txn.type === 'buy' || txn.type === 'buy_call' || txn.type === 'buy_put') {
          runningBalance -= convertedAmount;
        } else if (txn.type === 'sell' || txn.type === 'sell_call' || txn.type === 'sell_put') {
          runningBalance += convertedAmount;
        }
      });

      dataPoints.push({
        date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: Math.max(0, runningBalance)
      });
    });

    // Add current value as final point (convert each account balance)
    const currentTotal = accts.reduce((sum, acc) => {
      const accCurrency = (acc.currency || 'USD') as import("@/lib/currency").Currency;
      return sum + convertAmount(acc.balance || 0, accCurrency);
    }, 0);
    
    if (dataPoints.length > 0) {
      dataPoints.push({
        date: 'Now',
        value: currentTotal
      });
    }

    setPortfolioData(dataPoints);
    setTotalValue(currentTotal);
    setTotalGain(currentTotal - totalDeposited);
    setGainPercent(totalDeposited > 0 ? ((currentTotal - totalDeposited) / totalDeposited) * 100 : 0);
  };

  const calculateHoldings = (txns: Transaction[], accts: Account[]) => {
    const holdingsMap = new Map<string, { quantity: number; totalCost: number; accountId: string; currency: string }>();

    txns.forEach(txn => {
      if (!txn.asset_symbol) return;

      const account = accts.find(acc => acc.id === txn.account_id);
      const currency = account?.currency || 'USD';
      const current = holdingsMap.get(txn.asset_symbol) || { quantity: 0, totalCost: 0, accountId: txn.account_id, currency };
      
      if (txn.type === 'buy' || txn.type === 'buy_call' || txn.type === 'buy_put') {
        current.quantity += txn.quantity || 0;
        current.totalCost += txn.amount;
      } else if (txn.type === 'sell' || txn.type === 'sell_call' || txn.type === 'sell_put') {
        current.quantity -= txn.quantity || 0;
        current.totalCost -= txn.amount;
      } else if (txn.type === 'short_sell') {
        current.quantity -= txn.quantity || 0;
      } else if (txn.type === 'cover_short') {
        current.quantity += txn.quantity || 0;
        current.totalCost += txn.amount;
      }
      
      holdingsMap.set(txn.asset_symbol, current);
    });

    const holdingsList: Holding[] = [];
    holdingsMap.forEach((value, symbol) => {
      if (value.quantity > 0) {
        const avgPrice = value.totalCost / value.quantity;
        
        holdingsList.push({
          symbol,
          quantity: value.quantity,
          avgPrice,
          currentValue: avgPrice * value.quantity,
          currency: value.currency,
        });
      }
    });

    return holdingsList;
  };

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  const isPositive = totalGain >= 0;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t.portfolio.title}</h1>
          <p className="text-muted-foreground">{t.portfolio.subtitle}</p>
        </div>

        {/* Portfolio Summary Cards */}
        <div className="grid gap-4 md:grid-cols-3 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t.portfolio.totalValue}</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatAmount(totalValue)}</div>
              <p className="text-xs text-muted-foreground">{t.portfolio.acrossAllAccounts}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t.portfolio.totalGainLoss}</CardTitle>
              {isPositive ? (
                <TrendingUp className="h-4 w-4 text-green-500" />
              ) : (
                <TrendingDown className="h-4 w-4 text-red-500" />
              )}
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
                {isPositive ? '+' : ''}{formatAmount(totalGain)}
              </div>
              <p className={`text-xs ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
                {isPositive ? '+' : ''}{gainPercent.toFixed(2)}%
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{t.portfolio.totalHoldings}</CardTitle>
              <PieChart className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{holdings.length}</div>
              <p className="text-xs text-muted-foreground">{t.portfolio.activePositions}</p>
            </CardContent>
          </Card>
        </div>

        {/* Portfolio Growth Chart */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>{t.portfolio.portfolioGrowth}</CardTitle>
            <CardDescription>{t.portfolio.historicalValue}</CardDescription>
          </CardHeader>
          <CardContent>
            {portfolioData.length > 0 ? (
              <ResponsiveContainer width="100%" height={350}>
                <LineChart data={portfolioData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis 
                    dataKey="date" 
                    className="text-xs"
                    tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <YAxis 
                    className="text-xs"
                    tick={{ fill: 'hsl(var(--muted-foreground))' }}
                    tickFormatter={(value) => formatAmount(value)}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                    formatter={(value: number) => [formatAmount(value), t.portfolio.portfolioGrowth]}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="value" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2}
                    name={t.portfolio.portfolioGrowth}
                    dot={{ fill: 'hsl(var(--primary))' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {t.portfolio.noHistory}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Current Holdings */}
        <Card>
          <CardHeader>
            <CardTitle>{t.portfolio.currentHoldings}</CardTitle>
            <CardDescription>{t.portfolio.activeInvestments}</CardDescription>
          </CardHeader>
          <CardContent>
            {holdings.length > 0 ? (
              <div className="space-y-4">
                {holdings.map((holding) => (
                  <div key={holding.symbol} className="flex items-center justify-between p-4 border border-border rounded-lg">
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">{holding.symbol}</h3>
                      <p className="text-sm text-muted-foreground">
                        {holding.quantity.toFixed(4)} {t.portfolio.shares} @ {formatCurrency(holding.avgPrice, holding.currency as Currency)} {t.portfolio.avg}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatCurrency(holding.currentValue, holding.currency as Currency)}</p>
                      <p className="text-xs text-muted-foreground">{t.portfolio.currentValue}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {t.portfolio.noHoldings}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Portfolio;