import { Globe, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "sonner";
import type { Language } from "@/i18n/translations";
import type { Currency } from "@/lib/currency";
import { CURRENCY_SYMBOLS } from "@/lib/currency";

export const LanguageSelector = () => {
  const { language, setLanguage, currency, setCurrency, t } = useLanguage();

  const languages = [
    { code: "en" as const, label: "English", flag: "🇺🇸" },
    { code: "fr" as const, label: "Français", flag: "🇫🇷" },
    { code: "zh" as const, label: "中文", flag: "🇨🇳" },
  ];

  const currencies: Currency[] = ['USD', 'CAD', 'CNY'];

  const handleLanguageChange = async (lang: Language) => {
    setLanguage(lang);
    toast.success("Language preference saved");
  };

  const handleCurrencyChange = async (curr: Currency) => {
    setCurrency(curr);
    toast.success("Currency preference saved");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon">
          <Globe className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-background w-56">
        <DropdownMenuLabel>Language</DropdownMenuLabel>
        {languages.map((lang) => (
          <DropdownMenuItem
            key={lang.code}
            onClick={() => handleLanguageChange(lang.code)}
            className={language === lang.code ? "bg-accent" : ""}
          >
            <span className="mr-2">{lang.flag}</span>
            {lang.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Currency</DropdownMenuLabel>
        {currencies.map((curr) => (
          <DropdownMenuItem
            key={curr}
            onClick={() => handleCurrencyChange(curr)}
            className={currency === curr ? "bg-accent" : ""}
          >
            {CURRENCY_SYMBOLS[curr]} {t.currency[curr.toLowerCase() as 'usd' | 'cad' | 'cny']}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
