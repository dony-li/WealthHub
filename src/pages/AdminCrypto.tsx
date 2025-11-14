import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import Navbar from "@/components/Navbar";

interface Crypto {
  id: string;
  symbol: string;
  name: string;
  blockchain: string;
  wallet_address: string | null;
  is_active: boolean;
  price_usd: number;
}

const AdminCrypto = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cryptos, setCryptos] = useState<Crypto[]>([]);

  useEffect(() => {
    checkAdmin();
  }, []);

  const checkAdmin = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      navigate("/auth");
      return;
    }

    const { data: roles } = await supabase
      .from("user_roles" as any)
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .single();

    if (!roles) {
      toast.error("Admin access required");
      navigate("/dashboard");
      return;
    }

    setIsAdmin(true);
    fetchCryptos();
  };

  const fetchCryptos = async () => {
    const { data, error } = await supabase
      .from("supported_cryptos" as any)
      .select("*")
      .order("symbol");

    if (error) {
      console.error("Error fetching cryptos:", error);
      toast.error("Failed to load cryptocurrencies");
      return;
    }

    setCryptos((data as any) || []);
    setLoading(false);
  };

  const handleUpdate = async (id: string, field: string, value: any) => {
    setCryptos(prev =>
      prev.map(c => c.id === id ? { ...c, [field]: value } : c)
    );
  };

  const handleSave = async (crypto: Crypto) => {
    setSaving(true);

    const { error } = await supabase
      .from("supported_cryptos" as any)
      .update({
        wallet_address: crypto.wallet_address,
        is_active: crypto.is_active,
        price_usd: crypto.price_usd
      } as any)
      .eq("id", crypto.id);

    if (error) {
      console.error("Error updating crypto:", error);
      toast.error("Failed to save changes");
    } else {
      toast.success(`${crypto.symbol} updated successfully`);
    }

    setSaving(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <Navbar />
      <div className="container max-w-6xl mx-auto py-8 px-4">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">Crypto Payment Settings</h1>
          <p className="text-muted-foreground">
            Configure wallet addresses and enable cryptocurrency payment options
          </p>
        </div>

        <div className="grid gap-6">
          {cryptos.map((crypto) => (
            <Card key={crypto.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{crypto.name} ({crypto.symbol})</CardTitle>
                    <CardDescription>{crypto.blockchain}</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`active-${crypto.id}`}>Active</Label>
                    <Switch
                      id={`active-${crypto.id}`}
                      checked={crypto.is_active}
                      onCheckedChange={(checked) =>
                        handleUpdate(crypto.id, "is_active", checked)
                      }
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor={`wallet-${crypto.id}`}>Wallet Address</Label>
                  <Input
                    id={`wallet-${crypto.id}`}
                    placeholder="Enter wallet address"
                    value={crypto.wallet_address || ""}
                    onChange={(e) =>
                      handleUpdate(crypto.id, "wallet_address", e.target.value)
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor={`price-${crypto.id}`}>Price (USD)</Label>
                  <Input
                    id={`price-${crypto.id}`}
                    type="number"
                    step="0.01"
                    value={crypto.price_usd}
                    onChange={(e) =>
                      handleUpdate(crypto.id, "price_usd", parseFloat(e.target.value))
                    }
                  />
                </div>

                <Button
                  onClick={() => handleSave(crypto)}
                  disabled={saving || !crypto.wallet_address}
                  className="w-full"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AdminCrypto;