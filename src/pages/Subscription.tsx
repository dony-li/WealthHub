import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Copy, CheckCircle2, AlertCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";

interface Crypto {
  id: string;
  symbol: string;
  name: string;
  blockchain: string;
  wallet_address: string;
  price_usd: number;
}

const Subscription = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [cryptos, setCryptos] = useState<Crypto[]>([]);
  const [selectedCrypto, setSelectedCrypto] = useState<Crypto | null>(null);
  const [transactionHash, setTransactionHash] = useState("");
  const [cryptoAmount, setCryptoAmount] = useState("");
  const [currentPaymentId, setCurrentPaymentId] = useState<string | null>(null);

  useEffect(() => {
    checkAuth();
    fetchCryptos();
  }, []);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      navigate("/auth");
      return;
    }
    setUser(user);
    setLoading(false);
  };

  const fetchCryptos = async () => {
    const { data, error } = await supabase
      .from("supported_cryptos" as any)
      .select("*")
      .eq("is_active", true)
      .not("wallet_address", "is", null);

    if (error) {
      console.error("Error fetching cryptos:", error);
      toast.error("Failed to load payment options");
      return;
    }

    setCryptos((data as any) || []);
  };

  const handleCryptoSelect = (cryptoId: string) => {
    const crypto = cryptos.find(c => c.id === cryptoId);
    setSelectedCrypto(crypto || null);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard!");
  };

  const handleSubmitPayment = async () => {
    if (!selectedCrypto || !transactionHash || !cryptoAmount) {
      toast.error("Please fill in all fields");
      return;
    }

    if (!user) {
      toast.error("Please sign in first");
      navigate("/auth");
      return;
    }

    setSubmitting(true);

    try {
      const { data: payment, error: insertError } = await supabase
        .from("crypto_payments" as any)
        .insert({
          user_id: user.id,
          crypto_id: selectedCrypto.id,
          transaction_hash: transactionHash,
          amount_crypto: parseFloat(cryptoAmount),
          amount_usd: selectedCrypto.price_usd,
          wallet_address: selectedCrypto.wallet_address,
          status: "pending"
        } as any)
        .select()
        .single();

      if (insertError) {
        if (insertError.code === '23505') {
          toast.error("This transaction hash has already been submitted");
        } else {
          toast.error("Failed to submit payment. Please try again.");
        }
        setSubmitting(false);
        return;
      }

      const paymentData = payment as any;
      setCurrentPaymentId(paymentData.id);
      
      // Notify admins
      supabase.functions.invoke("notify-payment-submission", {
        body: { paymentId: paymentData.id },
      }).catch(err => console.error("Failed to notify admins:", err));
      
      toast.success("Payment submitted! Verifying transaction...");
      
      // Auto-verify after submission
      await verifyPayment(paymentData.id);
      
    } catch (error) {
      console.error("Error submitting payment:", error);
      toast.error("Failed to submit payment");
    } finally {
      setSubmitting(false);
    }
  };

  const verifyPayment = async (paymentId?: string) => {
    const idToVerify = paymentId || currentPaymentId;
    
    if (!idToVerify) {
      toast.error("No payment to verify");
      return;
    }

    setVerifying(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        toast.error("Please sign in to verify payment");
        navigate("/auth");
        return;
      }

      const response = await supabase.functions.invoke("verify-crypto-payment", {
        body: { paymentId: idToVerify },
      });

      if (response.error) {
        toast.error(response.error.message || "Verification failed");
        setVerifying(false);
        return;
      }

      if (response.data.success) {
        toast.success(response.data.message);
        setTimeout(() => {
          navigate("/chat");
        }, 2000);
      } else {
        toast.error(response.data.error || "Verification failed");
      }
    } catch (error) {
      console.error("Error verifying payment:", error);
      toast.error("Verification failed. Please try again later.");
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <Navbar />
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold mb-2">{t.subscription.title}</h1>
          <p className="text-muted-foreground">
            {t.subscription.subtitle}
          </p>
        </div>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{t.subscription.payWithCrypto}</CardTitle>
            <CardDescription>
              {t.subscription.sendPayment}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {cryptos.length === 0 ? (
              <div className="text-center py-8">
                <AlertCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground">
                  No payment options available yet. Please check back later.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label>{t.subscription.selectCrypto}</Label>
                  <Select onValueChange={handleCryptoSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder={t.subscription.selectPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {cryptos.map((crypto) => (
                        <SelectItem key={crypto.id} value={crypto.id}>
                          {crypto.name} ({crypto.symbol}) - {crypto.blockchain}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedCrypto && (
                  <>
                    <Card className="bg-primary/5 border-primary/20">
                      <CardContent className="pt-6 space-y-4">
                        <div>
                          <Label className="text-sm text-muted-foreground">
                            Wallet Address
                          </Label>
                          <div className="flex items-center gap-2 mt-1">
                            <code className="flex-1 p-2 bg-background rounded text-sm break-all">
                              {selectedCrypto.wallet_address}
                            </code>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => copyToClipboard(selectedCrypto.wallet_address)}
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <div>
                          <Label className="text-sm text-muted-foreground">
                            Price
                          </Label>
                          <p className="text-2xl font-bold mt-1">
                            ${selectedCrypto.price_usd.toFixed(2)} USD
                          </p>
                          <p className="text-sm text-muted-foreground mt-1">
                            Send the equivalent amount in {selectedCrypto.symbol}
                          </p>
                        </div>
                      </CardContent>
                    </Card>

                    <div className="space-y-2">
                      <Label htmlFor="amount">
                        Amount Sent ({selectedCrypto.symbol})
                      </Label>
                      <Input
                        id="amount"
                        type="number"
                        step="0.00000001"
                        placeholder="0.00"
                        value={cryptoAmount}
                        onChange={(e) => setCryptoAmount(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="txHash">{t.subscription.txHash}</Label>
                      <Input
                        id="txHash"
                        placeholder={t.subscription.txHashPlaceholder}
                        value={transactionHash}
                        onChange={(e) => setTransactionHash(e.target.value)}
                      />
                    </div>

                    <Button
                      className="w-full"
                      size="lg"
                      onClick={handleSubmitPayment}
                      disabled={submitting || verifying}
                    >
                      {submitting || verifying ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          {submitting ? t.common.loading : t.subscription.verifying}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          {t.subscription.submitPayment}
                        </>
                      )}
                    </Button>

                    {currentPaymentId && (
                      <Button
                        className="w-full"
                        variant="outline"
                        onClick={() => verifyPayment()}
                        disabled={verifying}
                      >
                        {verifying ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Verifying...
                          </>
                        ) : (
                          "Verify Payment Again"
                        )}
                      </Button>
                    )}
                  </>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-primary" />
              Important: Verification Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-primary/5 p-4 rounded-lg border border-primary/20">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                Automatic Verification
              </h4>
              <p className="text-sm text-muted-foreground mb-2">
                Most transactions are verified automatically within <strong>5-15 minutes</strong> after blockchain confirmation.
              </p>
              <ul className="text-sm text-muted-foreground space-y-1 ml-4">
                <li>• Bitcoin: Usually 1-3 confirmations (10-30 minutes)</li>
                <li>• Ethereum: Usually 12-35 confirmations (3-7 minutes)</li>
                <li>• Other chains: Varies by network</li>
              </ul>
            </div>

            <div className="bg-yellow-500/5 p-4 rounded-lg border border-yellow-500/20">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-yellow-500" />
                Manual Review
              </h4>
              <p className="text-sm text-muted-foreground">
                If automatic verification fails after 3 attempts, our team will be notified for manual review. 
                Manual reviews are typically completed within <strong>2-24 hours</strong> depending on the time of day.
              </p>
            </div>

            <div className="text-sm text-muted-foreground">
              <p className="mb-2">
                <strong>What to do after submitting:</strong>
              </p>
              <ol className="list-decimal list-inside space-y-1 ml-2">
                <li>Wait for blockchain confirmation (your wallet will show this)</li>
                <li>Try the "Verify Payment Again" button after 15 minutes</li>
                <li>Check your email for admin notifications if needed</li>
                <li>Contact support if not activated within 24 hours</li>
              </ol>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>How it works</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
              <li>Select your preferred cryptocurrency</li>
              <li>Send the exact amount to the displayed wallet address</li>
              <li>Copy your transaction hash from your wallet</li>
              <li>Paste the transaction hash and submit for verification</li>
              <li>Wait for blockchain confirmation and automatic verification</li>
              <li>Once verified, PRO access is activated immediately!</li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Subscription;