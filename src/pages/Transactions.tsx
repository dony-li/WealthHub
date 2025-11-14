import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Plus, Edit2, Trash2, Search, CalendarIcon } from "lucide-react";
import { formatCurrency, Currency } from "@/lib/currency";
import { useLanguage } from "@/contexts/LanguageContext";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CSVImportDialog } from "@/components/CSVImportDialog";

interface Transaction {
  id: string;
  type: string;
  amount: number;
  description: string;
  category: string;
  transaction_date: string;
  account_id: string;
  asset_type?: string;
  asset_symbol?: string;
  quantity?: number;
  price_per_unit?: number;
  fees?: number;
  strike_price?: number;
  expiration_date?: string;
  contract_size?: number;
  option_premium?: number;
}

interface Account {
  id: string;
  name: string;
  currency?: string;
}

interface PortfolioPosition {
  symbol: string;
  assetType: string;
  quantity: number;
  averageCost: number;
  totalCost: number;
  accountId: string;
}

const Transactions = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filteredTransactions, setFilteredTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [portfolioSnapshot, setPortfolioSnapshot] = useState<PortfolioPosition[]>([]);
  const [formData, setFormData] = useState({
    account_id: "",
    type: "deposit",
    amount: "",
    description: "",
    category: "",
    asset_type: "",
    asset_symbol: "",
    quantity: "",
    price_per_unit: "",
    fees: "",
    strike_price: "",
    expiration_date: "",
    contract_size: "100",
    option_premium: "",
    transaction_date: new Date(),
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      await fetchAccounts();
      fetchTransactions();
    };
    checkAuth();
  }, [navigate]);

  const fetchAccounts = async () => {
    const { data } = await supabase.from("accounts").select("id, name, currency");
    if (data) {
      setAccounts(data);
      if (data.length > 0 && !formData.account_id) {
        setFormData(prev => ({ ...prev, account_id: data[0].id }));
      }
    }
  };

  const fetchTransactions = async () => {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("transaction_date", { ascending: false });

    if (error) {
      toast.error("Failed to fetch transactions");
    } else {
      setTransactions(data || []);
      setFilteredTransactions(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredTransactions(transactions);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = transactions.filter((transaction) => {
      const matchesSymbol = transaction.asset_symbol?.toLowerCase().includes(query);
      const matchesDescription = transaction.description?.toLowerCase().includes(query);
      const matchesCategory = transaction.category?.toLowerCase().includes(query);
      const matchesType = transaction.type.toLowerCase().includes(query);
      const matchesAssetType = transaction.asset_type?.toLowerCase().includes(query);
      const matchesAmount = transaction.amount.toString().includes(query);
      
      return matchesSymbol || matchesDescription || matchesCategory || 
             matchesType || matchesAssetType || matchesAmount;
    });

    setFilteredTransactions(filtered);
  }, [searchQuery, transactions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Validate asset transactions
    if ((formData.type === "buy" || formData.type === "sell" || formData.type === "short_sell" || formData.type === "cover_short") && !formData.asset_type) {
      toast.error("Asset type is required for buy/sell transactions");
      return;
    }

    // For asset transactions, calculate missing field if needed
    let finalFormData = { ...formData };
    if (formData.type === "buy" || formData.type === "sell" || formData.type === "short_sell" || formData.type === "cover_short") {
      const hasQuantity = formData.quantity && parseFloat(formData.quantity) > 0;
      const hasPrice = formData.price_per_unit && parseFloat(formData.price_per_unit) > 0;
      const hasAmount = formData.amount && parseFloat(formData.amount) > 0;
      const filledCount = [hasQuantity, hasPrice, hasAmount].filter(Boolean).length;
      
      if (filledCount < 2) {
        toast.error("Please provide at least 2 of: Quantity, Price Per Unit, or Total Amount");
        return;
      }

      // Calculate the missing field
      if (!hasAmount && hasQuantity && hasPrice) {
        finalFormData.amount = (parseFloat(formData.quantity!) * parseFloat(formData.price_per_unit!)).toFixed(2);
      } else if (!hasQuantity && hasAmount && hasPrice) {
        finalFormData.quantity = (parseFloat(formData.amount!) / parseFloat(formData.price_per_unit!)).toFixed(8);
      } else if (!hasPrice && hasAmount && hasQuantity) {
        finalFormData.price_per_unit = (parseFloat(formData.amount!) / parseFloat(formData.quantity!)).toFixed(2);
      }
    }

    if ((formData.type.includes('call') || formData.type.includes('put')) && (!formData.strike_price || !formData.expiration_date)) {
      toast.error("Strike price and expiration date are required for options");
      return;
    }

    if (editingTransaction) {
      const updateData: any = {
        account_id: finalFormData.account_id,
        type: finalFormData.type,
        amount: parseFloat(finalFormData.amount),
        description: finalFormData.description,
        category: finalFormData.category,
        transaction_date: finalFormData.transaction_date.toISOString(),
      };

      if (finalFormData.asset_type) {
        updateData.asset_type = finalFormData.asset_type;
        updateData.asset_symbol = finalFormData.asset_symbol;
        updateData.quantity = finalFormData.quantity ? parseFloat(finalFormData.quantity) : null;
        updateData.price_per_unit = finalFormData.price_per_unit ? parseFloat(finalFormData.price_per_unit) : null;
        updateData.fees = finalFormData.fees ? parseFloat(finalFormData.fees) : 0;
      }

      // Add options-specific fields
      if (finalFormData.type.includes('call') || finalFormData.type.includes('put')) {
        updateData.strike_price = finalFormData.strike_price ? parseFloat(finalFormData.strike_price) : null;
        updateData.expiration_date = finalFormData.expiration_date || null;
        updateData.contract_size = finalFormData.contract_size ? parseInt(finalFormData.contract_size) : 100;
        updateData.option_premium = finalFormData.option_premium ? parseFloat(finalFormData.option_premium) : null;
      }

      const { error } = await supabase
        .from("transactions")
        .update(updateData)
        .eq("id", editingTransaction.id);

      if (error) {
        console.error('Update error:', error);
        let errorMessage = "Failed to update transaction";
        if (error.code === '23514') {
          errorMessage = "Invalid transaction type. Please refresh the page and try again.";
        } else if (error.code === '23503') {
          errorMessage = "Invalid account selected. Please select a valid account.";
        } else if (error.message) {
          errorMessage = `Error: ${error.message}`;
        }
        toast.error(errorMessage);
      } else {
        toast.success("Transaction updated successfully");
        await fetchTransactions();
        setOpen(false);
        resetForm();
      }
    } else {
      const insertData: any = {
        user_id: user.id,
        account_id: finalFormData.account_id,
        type: finalFormData.type,
        amount: parseFloat(finalFormData.amount),
        description: finalFormData.description,
        category: finalFormData.category,
        transaction_date: finalFormData.transaction_date.toISOString(),
      };

      if (finalFormData.asset_type) {
        insertData.asset_type = finalFormData.asset_type;
        insertData.asset_symbol = finalFormData.asset_symbol;
        insertData.quantity = finalFormData.quantity ? parseFloat(finalFormData.quantity) : null;
        insertData.price_per_unit = finalFormData.price_per_unit ? parseFloat(finalFormData.price_per_unit) : null;
        insertData.fees = finalFormData.fees ? parseFloat(finalFormData.fees) : 0;
      }

      // Add options-specific fields
      if (finalFormData.type.includes('call') || finalFormData.type.includes('put')) {
        insertData.strike_price = finalFormData.strike_price ? parseFloat(finalFormData.strike_price) : null;
        insertData.expiration_date = finalFormData.expiration_date || null;
        insertData.contract_size = finalFormData.contract_size ? parseInt(finalFormData.contract_size) : 100;
        insertData.option_premium = finalFormData.option_premium ? parseFloat(finalFormData.option_premium) : null;
      }

      const { error } = await supabase.from("transactions").insert(insertData);

      if (error) {
        console.error('Insert error:', error);
        let errorMessage = "Failed to create transaction";
        
        if (error.code === '23514') {
          errorMessage = "Invalid transaction type. Please refresh the page and try again.";
        } else if (error.code === '23503') {
          errorMessage = "Invalid account selected. Please select a valid account.";
        } else if (error.code === '23502') {
          errorMessage = "Missing required field. Please fill in all required fields.";
        } else if (error.message.includes('amount')) {
          errorMessage = "Invalid amount. Please enter a valid number.";
        } else if (error.message.includes('quantity')) {
          errorMessage = "Invalid quantity. Please enter a valid number.";
        } else if (error.message) {
          errorMessage = `Error: ${error.message}`;
        }
        
        toast.error(errorMessage, {
          description: "Check that all fields are filled correctly and try again."
        });
      } else {
        toast.success("Transaction created successfully");
        await fetchTransactions();
        setOpen(false);
        resetForm();
      }
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("transactions").delete().eq("id", id);

    if (error) {
      toast.error("Failed to delete transaction");
    } else {
      toast.success("Transaction deleted successfully");
      await fetchTransactions();
    }
  };

  const resetForm = () => {
    setFormData({
      account_id: accounts.length > 0 ? accounts[0].id : "",
      type: "deposit",
      amount: "",
      description: "",
      category: "",
      asset_type: "",
      asset_symbol: "",
      quantity: "",
      price_per_unit: "",
      fees: "",
      strike_price: "",
      expiration_date: "",
      contract_size: "100",
      option_premium: "",
      transaction_date: new Date(),
    });
    setEditingTransaction(null);
  };

  const openEditDialog = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setFormData({
      account_id: transaction.account_id,
      type: transaction.type,
      amount: transaction.amount.toString(),
      description: transaction.description,
      category: transaction.category,
      asset_type: transaction.asset_type || "",
      asset_symbol: transaction.asset_symbol || "",
      quantity: transaction.quantity?.toString() || "",
      price_per_unit: transaction.price_per_unit?.toString() || "",
      fees: transaction.fees?.toString() || "",
      strike_price: transaction.strike_price?.toString() || "",
      expiration_date: transaction.expiration_date || "",
      contract_size: transaction.contract_size?.toString() || "100",
      option_premium: transaction.option_premium?.toString() || "",
      transaction_date: new Date(transaction.transaction_date),
    });
    setOpen(true);
  };

  const calculatePortfolioSnapshot = (transaction: Transaction) => {
    // Get all transactions up to and including the selected one
    const transactionsUpToDate = transactions.filter(
      (t) => new Date(t.transaction_date) <= new Date(transaction.transaction_date)
    ).sort((a, b) => new Date(a.transaction_date).getTime() - new Date(b.transaction_date).getTime());

    const positions = new Map<string, PortfolioPosition>();

    transactionsUpToDate.forEach((t) => {
      if (!t.asset_symbol || !t.quantity || !t.price_per_unit) return;

      const key = `${t.asset_symbol}-${t.asset_type || 'unknown'}-${t.account_id}`;
      const existing = positions.get(key) || {
        symbol: t.asset_symbol,
        assetType: t.asset_type || 'unknown',
        quantity: 0,
        averageCost: 0,
        totalCost: 0,
        accountId: t.account_id,
      };

      // Calculate position changes
      if (t.type === 'buy' || t.type === 'buy_call' || t.type === 'buy_put') {
        const newQuantity = existing.quantity + t.quantity;
        const newTotalCost = existing.totalCost + (t.quantity * t.price_per_unit);
        existing.quantity = newQuantity;
        existing.totalCost = newTotalCost;
        existing.averageCost = newQuantity > 0 ? newTotalCost / newQuantity : 0;
      } else if (t.type === 'sell' || t.type === 'sell_call' || t.type === 'sell_put') {
        existing.quantity -= t.quantity;
        if (existing.quantity <= 0) {
          existing.quantity = 0;
          existing.totalCost = 0;
          existing.averageCost = 0;
        } else {
          existing.totalCost = existing.quantity * existing.averageCost;
        }
      } else if (t.type === 'short_sell') {
        existing.quantity -= t.quantity;
        existing.totalCost -= (t.quantity * t.price_per_unit);
        existing.averageCost = existing.quantity !== 0 ? existing.totalCost / existing.quantity : 0;
      } else if (t.type === 'cover_short') {
        existing.quantity += t.quantity;
        if (existing.quantity >= 0) {
          existing.quantity = 0;
          existing.totalCost = 0;
          existing.averageCost = 0;
        } else {
          existing.totalCost = existing.quantity * existing.averageCost;
        }
      }

      if (existing.quantity !== 0) {
        positions.set(key, existing);
      } else {
        positions.delete(key);
      }
    });

    return Array.from(positions.values()).filter(p => p.quantity !== 0);
  };

  const handleTransactionClick = (transaction: Transaction) => {
    if (selectedTransaction?.id === transaction.id) {
      setSelectedTransaction(null);
      setPortfolioSnapshot([]);
    } else {
      setSelectedTransaction(transaction);
      setPortfolioSnapshot(calculatePortfolioSnapshot(transaction));
    }
  };

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h1 className="text-3xl font-bold">{t.transactions.title}</h1>
            <div className="flex gap-2">
              <CSVImportDialog 
                accounts={accounts} 
                onImportComplete={fetchTransactions}
              />
              <Dialog open={open} onOpenChange={(isOpen) => {
                setOpen(isOpen);
                if (!isOpen) resetForm();
              }}>
                <DialogTrigger asChild>
                  <Button disabled={accounts.length === 0}>
                    <Plus className="mr-2 h-4 w-4" />
                    {t.transactions.addTransaction}
                  </Button>
                </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingTransaction ? "Edit Transaction" : "Create Transaction"}
                </DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="account">Account</Label>
                  <Select
                    value={formData.account_id}
                    onValueChange={(value) => setFormData({ ...formData, account_id: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type">Type</Label>
                  <Select
                    value={formData.type}
                    onValueChange={(value) => {
                      const newFormData = { ...formData, type: value };
                      // Auto-set asset type to "option" when call/put types are selected
                      if (value.includes('call') || value.includes('put')) {
                        newFormData.asset_type = 'option';
                      }
                      setFormData(newFormData);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="deposit">Deposit</SelectItem>
                      <SelectItem value="withdrawal">Withdrawal</SelectItem>
                      <SelectItem value="transfer">Transfer</SelectItem>
                      <SelectItem value="buy">Buy Asset</SelectItem>
                      <SelectItem value="sell">Sell Asset</SelectItem>
                      <SelectItem value="short_sell">Short Sell</SelectItem>
                      <SelectItem value="cover_short">Cover Short</SelectItem>
                      <SelectItem value="buy_call">Buy Call Option</SelectItem>
                      <SelectItem value="sell_call">Sell Call Option</SelectItem>
                      <SelectItem value="buy_put">Buy Put Option</SelectItem>
                      <SelectItem value="sell_put">Sell Put Option</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {(formData.type === "buy" || formData.type === "sell" || formData.type === "short_sell" || formData.type === "cover_short" || formData.type.includes('call') || formData.type.includes('put')) && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="asset_type">Asset Type</Label>
                      <Select
                        value={formData.asset_type}
                        onValueChange={(value) => setFormData({ ...formData, asset_type: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select asset type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stock">Stock</SelectItem>
                          <SelectItem value="option">Option</SelectItem>
                          <SelectItem value="etf">ETF</SelectItem>
                          <SelectItem value="bond">Bond</SelectItem>
                          <SelectItem value="mutual_fund">Mutual Fund</SelectItem>
                          <SelectItem value="crypto">Cryptocurrency</SelectItem>
                          <SelectItem value="real_estate">Real Estate</SelectItem>
                          <SelectItem value="commodity">Commodity</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="asset_symbol">Symbol/Ticker</Label>
                      <Input
                        id="asset_symbol"
                        placeholder="e.g., AAPL, BTC, VTSAX"
                        value={formData.asset_symbol}
                        onChange={(e) => setFormData({ ...formData, asset_symbol: e.target.value.toUpperCase() })}
                        required
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="quantity">Quantity</Label>
                        <Input
                          id="quantity"
                          type="number"
                          step="0.00000001"
                          placeholder="0.00"
                          value={formData.quantity}
                          onChange={(e) => {
                            const newFormData = { ...formData, quantity: e.target.value };
                            const isOption = formData.type.includes('call') || formData.type.includes('put');
                            
                            // Calculate amount based on quantity and price
                            if (e.target.value && newFormData.price_per_unit) {
                              if (isOption && newFormData.contract_size) {
                                // For options: amount = quantity * price * contract_size
                                newFormData.amount = (parseFloat(e.target.value) * parseFloat(newFormData.price_per_unit) * parseInt(newFormData.contract_size || '100')).toFixed(2);
                              } else {
                                // For stocks: amount = quantity * price
                                newFormData.amount = (parseFloat(e.target.value) * parseFloat(newFormData.price_per_unit)).toFixed(2);
                              }
                            }
                            setFormData(newFormData);
                          }}
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="price_per_unit">
                          {(formData.type.includes('call') || formData.type.includes('put')) ? 'Price/Share (Premium)' : 'Price Per Unit'}
                        </Label>
                        <Input
                          id="price_per_unit"
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={formData.price_per_unit}
                          onChange={(e) => {
                            const newFormData = { ...formData, price_per_unit: e.target.value };
                            const isOption = formData.type.includes('call') || formData.type.includes('put');
                            
                            // Calculate amount based on price and quantity
                            if (e.target.value && newFormData.quantity) {
                              if (isOption && newFormData.contract_size) {
                                // For options: amount = quantity * price * contract_size
                                newFormData.amount = (parseFloat(newFormData.quantity) * parseFloat(e.target.value) * parseInt(newFormData.contract_size || '100')).toFixed(2);
                              } else {
                                // For stocks: amount = quantity * price
                                newFormData.amount = (parseFloat(newFormData.quantity) * parseFloat(e.target.value)).toFixed(2);
                              }
                            }
                            setFormData(newFormData);
                          }}
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="fees">Fees/Commission</Label>
                      <Input
                        id="fees"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={formData.fees}
                        onChange={(e) => setFormData({ ...formData, fees: e.target.value })}
                      />
                    </div>
                    
                    {(formData.type.includes('call') || formData.type.includes('put')) && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="strike_price">Strike Price</Label>
                          <Input
                            id="strike_price"
                            type="number"
                            step="0.01"
                            placeholder="0.00"
                            value={formData.strike_price}
                            onChange={(e) => setFormData({ ...formData, strike_price: e.target.value })}
                            required
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="expiration_date">Expiration Date</Label>
                          <Input
                            id="expiration_date"
                            type="date"
                            value={formData.expiration_date}
                            onChange={(e) => setFormData({ ...formData, expiration_date: e.target.value })}
                            required
                          />
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="contract_size">Contract Size</Label>
                          <Input
                            id="contract_size"
                            type="number"
                            placeholder="100"
                            value={formData.contract_size}
                            onChange={(e) => {
                              const newFormData = { ...formData, contract_size: e.target.value };
                              // Recalculate amount when contract size changes
                              if (newFormData.quantity && newFormData.price_per_unit && e.target.value) {
                                newFormData.amount = (parseFloat(newFormData.quantity) * parseFloat(newFormData.price_per_unit) * parseInt(e.target.value)).toFixed(2);
                              }
                              setFormData(newFormData);
                            }}
                          />
                        </div>
                      </>
                    )}
                  </>
                )}
                <div className="space-y-2">
                  <Label htmlFor="amount">
                    {formData.type === "buy" || formData.type === "sell" ? "Total Amount" : "Amount"}
                  </Label>
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => {
                      const newFormData = { ...formData, amount: e.target.value };
                      // If we have amount and quantity, calculate price
                      if (e.target.value && newFormData.quantity && parseFloat(newFormData.quantity) !== 0) {
                        newFormData.price_per_unit = (parseFloat(e.target.value) / parseFloat(newFormData.quantity)).toFixed(2);
                      }
                      // If we have amount and price, calculate quantity
                      else if (e.target.value && newFormData.price_per_unit && parseFloat(newFormData.price_per_unit) !== 0) {
                        newFormData.quantity = (parseFloat(e.target.value) / parseFloat(newFormData.price_per_unit)).toFixed(8);
                      }
                      setFormData(newFormData);
                    }}
                    required={!(formData.type === "buy" || formData.type === "sell" || formData.type === "short_sell" || formData.type === "cover_short")}
                  />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="transaction_date">{t.transactions.date}</Label>
                   <Popover>
                     <PopoverTrigger asChild>
                       <Button
                         variant="outline"
                         className={cn(
                           "w-full justify-start text-left font-normal",
                           !formData.transaction_date && "text-muted-foreground"
                         )}
                       >
                         <CalendarIcon className="mr-2 h-4 w-4" />
                         {formData.transaction_date ? format(formData.transaction_date, "PPP") : <span>Pick a date</span>}
                       </Button>
                     </PopoverTrigger>
                     <PopoverContent className="w-auto p-0" align="start">
                       <Calendar
                         mode="single"
                         selected={formData.transaction_date}
                         onSelect={(date) => date && setFormData({ ...formData, transaction_date: date })}
                         initialFocus
                         className={cn("p-3 pointer-events-auto")}
                       />
                     </PopoverContent>
                   </Popover>
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="category">Category</Label>
                   <Input
                     id="category"
                     value={formData.category}
                     onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                   />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="description">Description</Label>
                   <Input
                     id="description"
                     value={formData.description}
                     onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                   />
                 </div>
                 <Button type="submit" className="w-full">
                   {editingTransaction ? "Update Transaction" : "Create Transaction"}
                 </Button>
              </form>
            </DialogContent>
          </Dialog>
          </div>
          </div>
          
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder={t.transactions.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
            {searchQuery && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-1 top-1/2 transform -translate-y-1/2 h-7"
                onClick={() => setSearchQuery("")}
              >
                {t.transactions.clear}
              </Button>
            )}
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground mb-4">
              {t.transactions.needAccount}
            </p>
            <Button onClick={() => navigate("/accounts")}>{t.transactions.goToAccounts}</Button>
          </div>
        ) : (
          <>
            {filteredTransactions.length === 0 && searchQuery ? (
              <div className="text-center py-12 rounded-lg border">
                <p className="text-muted-foreground mb-2">{t.transactions.noTransactions}</p>
                <p className="text-sm text-muted-foreground">
                  {t.transactions.tryAdjusting}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border">
                <ScrollArea className="h-[600px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.transactions.tableHeaders.date}</TableHead>
                        <TableHead>Account</TableHead>
                        <TableHead>{t.transactions.tableHeaders.type}</TableHead>
                        <TableHead>{t.transactions.tableHeaders.asset}</TableHead>
                        <TableHead className="text-right">{t.transactions.tableHeaders.quantity}</TableHead>
                        <TableHead className="text-right">{t.transactions.tableHeaders.amount}</TableHead>
                        <TableHead>{t.transactions.tableHeaders.optionsInfo}</TableHead>
                        <TableHead>{t.transactions.tableHeaders.category}</TableHead>
                        <TableHead>{t.transactions.tableHeaders.description}</TableHead>
                        <TableHead className="text-right">{t.transactions.tableHeaders.actions}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredTransactions.map((transaction) => (
                    <TableRow 
                      key={transaction.id}
                      className={cn(
                        "cursor-pointer transition-colors",
                        selectedTransaction?.id === transaction.id && "bg-muted"
                      )}
                      onClick={() => handleTransactionClick(transaction)}
                    >
                      <TableCell>
                        {new Date(transaction.transaction_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {accounts.find(a => a.id === transaction.account_id)?.name || "-"}
                      </TableCell>
                      <TableCell className="capitalize">
                        {transaction.type.replace('_', ' ')}
                      </TableCell>
                      <TableCell>
                        {transaction.asset_symbol ? (
                          <div>
                            <div className="font-medium">{transaction.asset_symbol}</div>
                            <div className="text-xs text-muted-foreground capitalize">
                              {transaction.asset_type?.replace('_', ' ')}
                            </div>
                          </div>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {transaction.quantity ? (
                          <div>
                            <div>{transaction.quantity}</div>
                            {transaction.price_per_unit && (
                              <div className="text-xs text-muted-foreground">
                                @ ${transaction.price_per_unit.toFixed(2)}
                              </div>
                            )}
                            {transaction.contract_size && transaction.contract_size !== 100 && (
                              <div className="text-xs text-muted-foreground">
                                {transaction.contract_size} shares/contract
                              </div>
                            )}
                          </div>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell
                        className={`text-right font-medium ${
                          transaction.type === "deposit" || transaction.type === "sell" || transaction.type === "sell_call" || transaction.type === "sell_put" || transaction.type === "cover_short"
                            ? "text-success"
                            : "text-destructive"
                        }`}
                      >
                        {(() => {
                          const account = accounts.find(a => a.id === transaction.account_id);
                          const currency = (account?.currency || 'USD') as Currency;
                          const sign = (transaction.type === "deposit" || transaction.type === "sell" || transaction.type === "sell_call" || transaction.type === "sell_put" || transaction.type === "cover_short") ? "+" : "-";
                          return `${sign}${formatCurrency(transaction.amount, currency)}`;
                        })()}
                        {transaction.fees && transaction.fees > 0 && (
                          <div className="text-xs text-muted-foreground">
                            Fee: {(() => {
                              const account = accounts.find(a => a.id === transaction.account_id);
                              const currency = (account?.currency || 'USD') as Currency;
                              return formatCurrency(transaction.fees, currency);
                            })()}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {transaction.strike_price ? (
                          <div className="text-sm">
                            <div>Strike: ${transaction.strike_price.toFixed(2)}</div>
                            {transaction.expiration_date && (
                              <div className="text-xs text-muted-foreground">
                                Exp: {new Date(transaction.expiration_date).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>{transaction.category || "-"}</TableCell>
                      <TableCell>{transaction.description || "-"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditDialog(transaction);
                            }}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(transaction.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}

            {selectedTransaction && portfolioSnapshot.length > 0 && (
              <div className="mt-6 rounded-lg border">
                <div className="p-4 border-b bg-muted/50">
                  <h2 className="text-lg font-semibold">
                    Portfolio Snapshot as of {new Date(selectedTransaction.transaction_date).toLocaleDateString()}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Positions held at the time of this transaction
                  </p>
                </div>
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Asset</TableHead>
                        <TableHead>Account</TableHead>
                        <TableHead className="text-right">Quantity</TableHead>
                        <TableHead className="text-right">Avg Cost</TableHead>
                        <TableHead className="text-right">Total Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {portfolioSnapshot.map((position, index) => {
                        const account = accounts.find(a => a.id === position.accountId);
                        const currency = (account?.currency || 'USD') as Currency;
                        return (
                          <TableRow key={index}>
                            <TableCell>
                              <div>
                                <div className="font-medium">{position.symbol}</div>
                                <div className="text-xs text-muted-foreground capitalize">
                                  {position.assetType.replace('_', ' ')}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              {account?.name || "-"}
                            </TableCell>
                            <TableCell className={cn(
                              "text-right font-medium",
                              position.quantity > 0 ? "text-success" : "text-destructive"
                            )}>
                              {position.quantity > 0 ? `+${position.quantity.toFixed(4)}` : position.quantity.toFixed(4)}
                              <div className="text-xs text-muted-foreground font-normal">
                                {position.quantity > 0 ? 'Long' : 'Short'}
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              {formatCurrency(Math.abs(position.averageCost), currency)}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatCurrency(Math.abs(position.totalCost), currency)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}

            {selectedTransaction && portfolioSnapshot.length === 0 && (
              <div className="mt-6 rounded-lg border p-8 text-center">
                <p className="text-muted-foreground">
                  No portfolio positions at the time of this transaction
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Transactions;
