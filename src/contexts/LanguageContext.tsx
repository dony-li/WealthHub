import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { translations, Language } from "@/i18n/translations";
import { supabase } from "@/integrations/supabase/client";
import { Currency, formatCurrency, convertCurrency } from "@/lib/currency";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  currency: Currency;
  setCurrency: (curr: Currency) => void;
  formatAmount: (amount: number) => string;
  convertAmount: (amount: number, fromCurrency: Currency) => number;
  t: typeof translations.en;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>("en");
  const [currency, setCurrencyState] = useState<Currency>("USD");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      setUserId(user?.id || null);
      
      // Load preferences when user logs in
      if (user?.id) {
        setTimeout(() => {
          loadUserPreferences(user.id);
        }, 0);
      } else {
        // Reset to defaults when logged out
        setLanguageState("en");
        setCurrencyState("USD");
      }
    });

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      const user = session?.user;
      setUserId(user?.id || null);
      if (user?.id) {
        loadUserPreferences(user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadUserPreferences = async (uid: string) => {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("language, default_currency")
        .eq("id", uid)
        .single();
      
      if (profile?.language) {
        setLanguageState(profile.language as Language);
      }
      if (profile?.default_currency) {
        setCurrencyState(profile.default_currency as Currency);
      }
    } catch (error) {
      console.error("Failed to load user preferences:", error);
    }
  };

  const setLanguage = async (lang: Language) => {
    setLanguageState(lang);
    
    // Save to database if user is logged in
    if (userId) {
      try {
        await supabase
          .from("profiles")
          .update({ language: lang })
          .eq("id", userId);
      } catch (error) {
        console.error("Failed to save language preference:", error);
      }
    }
  };

  const setCurrency = async (curr: Currency) => {
    setCurrencyState(curr);
    
    // Save to database if user is logged in
    if (userId) {
      try {
        await supabase
          .from("profiles")
          .update({ default_currency: curr })
          .eq("id", userId);
      } catch (error) {
        console.error("Failed to save currency preference:", error);
      }
    }
  };

  const formatAmount = (amount: number) => {
    return formatCurrency(amount, currency);
  };

  const convertAmount = (amount: number, fromCurrency: Currency) => {
    return convertCurrency(amount, fromCurrency, currency);
  };

  const value = {
    language,
    setLanguage,
    currency,
    setCurrency,
    formatAmount,
    convertAmount,
    t: translations[language] as typeof translations.en,
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return context;
};
