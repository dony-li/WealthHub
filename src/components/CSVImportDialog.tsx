import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import Papa from "papaparse";
import { useLanguage } from "@/contexts/LanguageContext";

interface CSVRow {
  account_name?: string;
  type?: string;
  amount?: string;
  description?: string;
  category?: string;
  transaction_date?: string;
  asset_type?: string;
  asset_symbol?: string;
  quantity?: string;
  price_per_unit?: string;
  fees?: string;
  strike_price?: string;
  expiration_date?: string;
  contract_size?: string;
  option_premium?: string;
}

interface ValidationResult {
  row: number;
  errors: string[];
  warnings: string[];
}

interface CSVImportDialogProps {
  accounts: Array<{ id: string; name: string }>;
  onImportComplete: () => void;
}

export const CSVImportDialog = ({ accounts, onImportComplete }: CSVImportDialogProps) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [csvData, setCsvData] = useState<CSVRow[]>([]);
  const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validTransactionTypes = [
    "deposit", "withdrawal", "transfer", "buy", "sell", 
    "short_sell", "cover_short", "buy_call", "sell_call", 
    "buy_put", "sell_put"
  ];

  const validAssetTypes = [
    "stock", "option", "etf", "bond", "mutual_fund", "crypto", 
    "real_estate", "commodity"
  ];

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
      toast.error("Please upload a valid CSV file");
      return;
    }

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const data = results.data as CSVRow[];
        setCsvData(data);
        validateCSVData(data);
      },
      error: (error) => {
        toast.error(`Failed to parse CSV: ${error.message}`);
      },
    });
  };

  const validateCSVData = (data: CSVRow[]) => {
    const results: ValidationResult[] = [];

    data.forEach((row, index) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      const rowNum = index + 1;

      // Required fields
      if (!row.account_name?.trim()) {
        errors.push("Account name is required");
      } else {
        const accountExists = accounts.some(
          acc => acc.name.toLowerCase() === row.account_name?.toLowerCase().trim()
        );
        if (!accountExists) {
          errors.push(`Account "${row.account_name}" not found`);
        }
      }

      if (!row.type?.trim()) {
        errors.push("Transaction type is required");
      } else if (!validTransactionTypes.includes(row.type.toLowerCase().trim())) {
        errors.push(`Invalid transaction type: ${row.type}`);
      }

      if (!row.amount?.trim()) {
        errors.push("Amount is required");
      } else if (isNaN(parseFloat(row.amount))) {
        errors.push("Amount must be a valid number");
      }

      if (!row.transaction_date?.trim()) {
        errors.push("Transaction date is required");
      } else {
        const date = new Date(row.transaction_date);
        if (isNaN(date.getTime())) {
          errors.push("Invalid date format (use YYYY-MM-DD)");
        }
      }

      // Asset transaction validation
      const assetTypes = ["buy", "sell", "short_sell", "cover_short"];
      const optionTypes = ["buy_call", "sell_call", "buy_put", "sell_put"];
      const type = row.type?.toLowerCase().trim();

      if (type && (assetTypes.includes(type) || optionTypes.includes(type))) {
        // For options, asset_type should be "option" but we'll auto-set it if not provided
        if (optionTypes.includes(type)) {
          if (row.asset_type?.trim() && row.asset_type.toLowerCase().trim() !== "option") {
            warnings.push("Asset type for options should be 'option' - will be auto-corrected");
          }
        } else if (!row.asset_type?.trim()) {
          errors.push("Asset type is required for buy/sell transactions");
        } else if (!validAssetTypes.includes(row.asset_type.toLowerCase().trim())) {
          errors.push(`Invalid asset type: ${row.asset_type}`);
        }

        if (!row.asset_symbol?.trim()) {
          warnings.push("Asset symbol is recommended");
        }

        // Options validation
        if (optionTypes.includes(type)) {
          if (!row.strike_price?.trim()) {
            errors.push("Strike price is required for options");
          } else if (isNaN(parseFloat(row.strike_price))) {
            errors.push("Strike price must be a valid number");
          }

          if (!row.expiration_date?.trim()) {
            errors.push("Expiration date is required for options");
          }
        }

        // Validate numeric fields if present
        if (row.quantity && isNaN(parseFloat(row.quantity))) {
          errors.push("Quantity must be a valid number");
        }
        if (row.price_per_unit && isNaN(parseFloat(row.price_per_unit))) {
          errors.push("Price per unit must be a valid number");
        }
        if (row.fees && isNaN(parseFloat(row.fees))) {
          errors.push("Fees must be a valid number");
        }
      }

      if (errors.length > 0 || warnings.length > 0) {
        results.push({ row: rowNum, errors, warnings });
      }
    });

    setValidationResults(results);
  };

  const handleImport = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please log in to import transactions");
      return;
    }

    const hasErrors = validationResults.some(result => result.errors.length > 0);
    if (hasErrors) {
      toast.error("Please fix all errors before importing");
      return;
    }

    setImporting(true);

    try {
      const transactionsToInsert = csvData.map(row => {
        const account = accounts.find(
          acc => acc.name.toLowerCase() === row.account_name?.toLowerCase().trim()
        );

        const baseTransaction: any = {
          user_id: user.id,
          account_id: account!.id,
          type: row.type!.toLowerCase().trim(),
          amount: parseFloat(row.amount!),
          description: row.description?.trim() || "",
          category: row.category?.trim() || "",
          transaction_date: new Date(row.transaction_date!).toISOString(),
        };

        // Determine if this is an options transaction
        const type = row.type?.toLowerCase().trim();
        const isOption = type && (type.includes('call') || type.includes('put'));
        
        // Add asset fields if applicable
        if (row.asset_type || isOption) {
          // Auto-set asset_type to "option" for option transactions
          baseTransaction.asset_type = isOption ? "option" : row.asset_type!.toLowerCase().trim();
          baseTransaction.asset_symbol = row.asset_symbol?.trim() || "";
          baseTransaction.quantity = row.quantity ? parseFloat(row.quantity) : null;
          baseTransaction.price_per_unit = row.price_per_unit ? parseFloat(row.price_per_unit) : null;
          baseTransaction.fees = row.fees ? parseFloat(row.fees) : 0;
        }

        // Add options fields if applicable
        if (isOption) {
          baseTransaction.strike_price = row.strike_price ? parseFloat(row.strike_price) : null;
          baseTransaction.expiration_date = row.expiration_date || null;
          baseTransaction.contract_size = row.contract_size ? parseInt(row.contract_size) : 100;
        }

        return baseTransaction;
      });

      const { error } = await supabase
        .from("transactions")
        .insert(transactionsToInsert);

      if (error) {
        console.error("Import error:", error);
        toast.error(`Failed to import: ${error.message}`);
      } else {
        toast.success(`Successfully imported ${transactionsToInsert.length} transactions`);
        setOpen(false);
        setCsvData([]);
        setValidationResults([]);
        onImportComplete();
      }
    } catch (error: any) {
      toast.error(`Import failed: ${error.message}`);
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const template = `account_name,type,amount,description,category,transaction_date,asset_type,asset_symbol,quantity,price_per_unit,fees,strike_price,expiration_date,contract_size
My Checking,deposit,1000.00,Salary payment,Income,2024-01-15,,,,,,,,
My Brokerage,buy,5000.00,Buy Apple stock,,2024-01-20,stock,AAPL,10,500.00,9.99,,,
My Brokerage,buy_call,250.00,Buy AAPL Call Option,,2024-01-25,option,AAPL,1,2.50,5.00,150.00,2024-03-15,100
My Checking,withdrawal,500.00,"Withdrawal from ATM, 123 Main St",Cash,2024-01-16,,,,,,,,
My Savings,deposit,2000.00,"Transfer from ""Corporate"" account",Transfer,2024-01-17,,,,,,,,`;

    const blob = new Blob([template], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transactions_template.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const hasErrors = validationResults.some(result => result.errors.length > 0);
  const hasWarnings = validationResults.some(result => result.warnings.length > 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="mr-2 h-4 w-4" />
          {t.transactions.importCSV}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>{t.transactions.csvImportTitle}</DialogTitle>
          <DialogDescription>
            {t.transactions.csvImportDescription}
          </DialogDescription>
        </DialogHeader>

        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-sm">
            <strong>{t.transactions.csvFormatTips}</strong>
            <ul className="list-disc ml-4 mt-2 space-y-1">
              <li>{t.transactions.csvTipCommas} <code className="text-xs bg-muted px-1 py-0.5 rounded">"Text, with comma"</code></li>
              <li>{t.transactions.csvTipQuotes} <code className="text-xs bg-muted px-1 py-0.5 rounded">"""Quoted"" text"</code></li>
              <li>{t.transactions.csvTipDate}</li>
              <li>{t.transactions.csvTipTemplate}</li>
            </ul>
          </AlertDescription>
        </Alert>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={downloadTemplate}
              className="flex-1"
            >
              <FileText className="mr-2 h-4 w-4" />
              {t.transactions.downloadTemplate}
            </Button>
            <div className="flex-1">
              <Input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="cursor-pointer"
              />
            </div>
          </div>

          {csvData.length > 0 && (
            <>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  {csvData.length} {csvData.length !== 1 ? t.transactions.rowsFound : t.transactions.row}
                </Badge>
                {hasErrors && (
                  <Badge variant="destructive">
                    <AlertCircle className="mr-1 h-3 w-3" />
                    {t.transactions.errorsFound}
                  </Badge>
                )}
                {hasWarnings && !hasErrors && (
                  <Badge variant="outline" className="text-yellow-600">
                    <AlertCircle className="mr-1 h-3 w-3" />
                    {t.transactions.warnings}
                  </Badge>
                )}
                {!hasErrors && !hasWarnings && (
                  <Badge variant="outline" className="text-green-600">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    {t.transactions.readyToImport}
                  </Badge>
                )}
              </div>

              {validationResults.length > 0 && (
                <ScrollArea className="h-32 border rounded-md p-4">
                  <div className="space-y-2">
                    {validationResults.map((result, idx) => (
                      <Alert
                        key={idx}
                        variant={result.errors.length > 0 ? "destructive" : "default"}
                      >
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          <strong>Row {result.row}:</strong>
                          {result.errors.map((error, i) => (
                            <div key={`error-${i}`} className="ml-2">• {error}</div>
                          ))}
                          {result.warnings.map((warning, i) => (
                            <div key={`warning-${i}`} className="ml-2 text-yellow-600">
                              ⚠ {warning}
                            </div>
                          ))}
                        </AlertDescription>
                      </Alert>
                    ))}
                  </div>
                </ScrollArea>
              )}

              <ScrollArea className="h-64 border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.transactions.row}</TableHead>
                      <TableHead>{t.transactions.account}</TableHead>
                      <TableHead>{t.transactions.type}</TableHead>
                      <TableHead>{t.transactions.amount}</TableHead>
                      <TableHead>{t.transactions.date}</TableHead>
                      <TableHead>{t.transactions.asset}</TableHead>
                      <TableHead>{t.transactions.status}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {csvData.map((row, index) => {
                      const validation = validationResults.find(v => v.row === index + 1);
                      const hasRowErrors = validation?.errors.length ?? 0 > 0;
                      
                      return (
                        <TableRow key={index} className={hasRowErrors ? "bg-destructive/10" : ""}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell>{row.account_name}</TableCell>
                          <TableCell>{row.type}</TableCell>
                          <TableCell>{row.amount}</TableCell>
                          <TableCell>{row.transaction_date}</TableCell>
                          <TableCell>{row.asset_symbol || "-"}</TableCell>
                          <TableCell>
                            {hasRowErrors ? (
                              <Badge variant="destructive">{t.transactions.error}</Badge>
                            ) : validation?.warnings.length ? (
                              <Badge variant="outline">{t.transactions.warning}</Badge>
                            ) : (
                              <Badge variant="outline" className="text-green-600">{t.transactions.valid}</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>

              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setCsvData([]);
                    setValidationResults([]);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }}
                >
                  {t.transactions.clear}
                </Button>
                <Button
                  onClick={handleImport}
                  disabled={hasErrors || importing || csvData.length === 0}
                >
                  {importing ? t.transactions.importing : `${t.transactions.importTransactions} ${csvData.length} ${csvData.length !== 1 ? t.transactions.transactions : t.transactions.transaction}`}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
