import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Edit2, Trash2 } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency, Currency } from "@/lib/currency";

interface Account {
  id: string;
  name: string;
  account_type: string;
  balance: number;
  currency: string;
  broker: string;
}

const Accounts = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    account_type: "cash",
    currency: "USD",
    broker: "",
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      fetchAccounts();
    };
    checkAuth();
  }, [navigate]);

  const fetchAccounts = async () => {
    const { data, error } = await supabase
      .from("accounts")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      toast.error(t.accounts.toasts.fetchError);
    } else {
      setAccounts(data || []);
    }
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (editingAccount) {
      const { error } = await supabase
        .from("accounts")
        .update({
          name: formData.name,
          account_type: formData.account_type,
          currency: formData.currency,
          broker: formData.broker,
        })
        .eq("id", editingAccount.id);

      if (error) {
        console.error('Update error:', error);
        let errorMessage: string = t.accounts.toasts.updateError;
        if (error.code === '23514') {
          errorMessage = t.accounts.toasts.invalidType;
        } else if (error.message) {
          errorMessage = `Error: ${error.message}`;
        }
        toast.error(errorMessage);
      } else {
        toast.success(t.accounts.toasts.updateSuccess);
        fetchAccounts();
        setOpen(false);
        resetForm();
      }
    } else {
      const { error } = await supabase.from("accounts").insert({
        user_id: user.id,
        name: formData.name,
        account_type: formData.account_type,
        currency: formData.currency,
        broker: formData.broker,
        balance: 0,
      });

      if (error) {
        console.error('Insert error:', error);
        let errorMessage: string = t.accounts.toasts.createError;
        if (error.code === '23514') {
          errorMessage = t.accounts.toasts.invalidType;
        } else if (error.message) {
          errorMessage = `Error: ${error.message}`;
        }
        toast.error(errorMessage);
      } else {
        toast.success(t.accounts.toasts.createSuccess);
        fetchAccounts();
        setOpen(false);
        resetForm();
      }
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("accounts").delete().eq("id", id);

    if (error) {
      toast.error(t.accounts.toasts.deleteError);
    } else {
      toast.success(t.accounts.toasts.deleteSuccess);
      fetchAccounts();
    }
  };

  const resetForm = () => {
    setFormData({ name: "", account_type: "cash", currency: "USD", broker: "" });
    setEditingAccount(null);
  };

  const openEditDialog = (account: Account) => {
    setEditingAccount(account);
    setFormData({
      name: account.name,
      account_type: account.account_type,
      currency: account.currency,
      broker: account.broker,
    });
    setOpen(true);
  };

  if (loading) {
    return <div>{t.common.loading}</div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">{t.accounts.title}</h1>
          <Dialog open={open} onOpenChange={(isOpen) => {
            setOpen(isOpen);
            if (!isOpen) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                {t.accounts.addAccount}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingAccount ? t.accounts.editAccount : t.accounts.createAccount}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">{t.accounts.accountName}</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type">{t.accounts.accountType}</Label>
                  <Select
                    value={formData.account_type}
                    onValueChange={(value) => setFormData({ ...formData, account_type: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">{t.accounts.types.cash}</SelectItem>
                      <SelectItem value="margin">{t.accounts.types.margin}</SelectItem>
                      <SelectItem value="ira">{t.accounts.types.ira}</SelectItem>
                      <SelectItem value="roth_ira">{t.accounts.types.roth_ira}</SelectItem>
                      <SelectItem value="401k">{t.accounts.types["401k"]}</SelectItem>
                      <SelectItem value="brokerage">{t.accounts.types.brokerage}</SelectItem>
                      <SelectItem value="checking">{t.accounts.types.checking}</SelectItem>
                      <SelectItem value="savings">{t.accounts.types.savings}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="currency">{t.accounts.currency}</Label>
                  <Select
                    value={formData.currency}
                    onValueChange={(value) => setFormData({ ...formData, currency: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USD">USD - {t.currency.usd}</SelectItem>
                      <SelectItem value="CAD">CAD - {t.currency.cad}</SelectItem>
                      <SelectItem value="CNY">CNY - {t.currency.cny}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="broker">Broker</Label>
                  <Input
                    id="broker"
                    value={formData.broker}
                    onChange={(e) => setFormData({ ...formData, broker: e.target.value })}
                    placeholder="e.g., Fidelity, TD Ameritrade"
                    required
                  />
                </div>
                <Button type="submit" className="w-full">
                  {editingAccount ? t.accounts.updateAccount : t.accounts.createAccount}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accounts.map((account) => (
            <Card key={account.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">{account.name}</CardTitle>
                <div className="flex gap-2">
                  <Button variant="ghost" size="icon" onClick={() => openEditDialog(account)}>
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(account.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-2">
                  {t.accounts.types[account.account_type as keyof typeof t.accounts.types] || account.account_type}
                </p>
                <p className="text-xs text-muted-foreground mb-2">
                  Broker: {account.broker}
                </p>
                <p className="text-2xl font-bold text-foreground">
                  {formatCurrency(account.balance, account.currency as Currency)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t.accounts.balanceUpdatesAuto}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Accounts;
