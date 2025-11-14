import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, User, Globe, DollarSign } from "lucide-react";
import Navbar from "@/components/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";
import type { Language } from "@/i18n/translations";
import type { Currency } from "@/lib/currency";
import { CURRENCY_SYMBOLS } from "@/lib/currency";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

const Profile = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const { language, setLanguage, currency, setCurrency, t } = useLanguage();

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      navigate("/auth");
      return;
    }

    setUser(user);
    
    // Fetch last login
    const { data: profile } = await supabase
      .from("profiles")
      .select("last_login_at")
      .eq("id", user.id)
      .single();
    
    if (profile?.last_login_at) {
      setLastLogin(profile.last_login_at);
    }
    
    setLoading(false);
  };

  const languages = [
    { code: "en" as const, label: "English", flag: "🇺🇸" },
    { code: "fr" as const, label: "Français", flag: "🇫🇷" },
    { code: "zh" as const, label: "中文", flag: "🇨🇳" },
  ];

  const currencies: Currency[] = ['USD', 'CAD', 'CNY'];

  const handleLanguageChange = async (lang: Language) => {
    await setLanguage(lang);
    toast.success(t.profile.languageSaved);
  };

  const handleCurrencyChange = async (curr: Currency) => {
    await setCurrency(curr);
    toast.success(t.profile.currencySaved);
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
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">{t.profile.title}</h1>
          <p className="text-muted-foreground">
            {t.profile.subtitle}
          </p>
        </div>

        <div className="space-y-6">
          {/* Account Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                {t.profile.accountInfo}
              </CardTitle>
              <CardDescription>
                {t.profile.accountInfoDesc}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-sm text-muted-foreground">{t.profile.email}</Label>
                <p className="font-medium">{user?.email}</p>
              </div>
              {lastLogin && (
                <div>
                  <Label className="text-sm text-muted-foreground">{t.profile.lastLogin}</Label>
                  <p className="font-medium">{new Date(lastLogin).toLocaleString()}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Language Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-5 w-5" />
                {t.profile.language}
              </CardTitle>
              <CardDescription>
                {t.profile.languageDesc}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select value={language} onValueChange={(value) => handleLanguageChange(value as Language)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languages.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      <span className="flex items-center gap-2">
                        <span>{lang.flag}</span>
                        <span>{lang.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {/* Currency Settings */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                {t.profile.currency}
              </CardTitle>
              <CardDescription>
                {t.profile.currencyDesc}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Select value={currency} onValueChange={(value) => handleCurrencyChange(value as Currency)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((curr) => (
                    <SelectItem key={curr} value={curr}>
                      <span className="flex items-center gap-2">
                        <span>{CURRENCY_SYMBOLS[curr]}</span>
                        <span>{t.currency[curr.toLowerCase() as 'usd' | 'cad' | 'cny']}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Profile;
