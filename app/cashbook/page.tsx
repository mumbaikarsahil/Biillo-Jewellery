"use client";

import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import { Save, RefreshCw, Store, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface SheetInputProps {
  value: string | number;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  type?: string;
  align?: "left" | "center" | "right";
  readOnly?: boolean;
  placeholder?: string;
}

const SheetInput = ({
  value,
  onChange,
  className = "",
  type = "text",
  align = "left",
  readOnly = false,
  placeholder = "",
}: SheetInputProps) => (
  <input
    type={type}
    value={value}
    onChange={onChange}
    readOnly={readOnly}
    placeholder={placeholder}
    className={`w-full h-full min-h-[24px] px-1 border-none bg-transparent focus:ring-1 focus:ring-blue-500 focus:outline-none outline-none ${
      align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"
    } ${readOnly ? "text-slate-700" : ""} ${className}`}
  />
);

type Denominations = {
  "500": string; "200": string; "100": string; "50": string;
  "20": string; "10": string; "5": string; "2": string; "1": string;
};

const EMPTY_DENOMINATIONS: Denominations = {
  "500": "", "200": "", "100": "", "50": "",
  "20": "", "10": "", "5": "", "2": "", "1": "",
};

const normalizeDenominations = (raw: any): Denominations => {
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  const result: Denominations = { ...EMPTY_DENOMINATIONS };
  if (parsed && typeof parsed === "object") {
    (Object.keys(EMPTY_DENOMINATIONS) as (keyof Denominations)[]).forEach((k) => {
      const val = parsed[k];
      result[k] = val !== null && val !== undefined ? String(val) : "";
    });
  }
  return result;
};

const formatDateShort = (isoString: string) => {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
};

const formatAdvanceDates = (history: any): string => {
  let arr = history;
  if (typeof arr === "string") {
    try {
      arr = JSON.parse(arr);
    } catch {
      return "";
    }
  }
  if (!Array.isArray(arr) || arr.length === 0) return "";

  const dates = arr
    .map((entry: any) => entry?.date || entry?.payment_date || entry?.created_at || entry?.paid_at)
    .filter(Boolean)
    .map((d: string) => {
      const parsed = new Date(d);
      return Number.isNaN(parsed.getTime()) ? String(d) : formatDateShort(d);
    });

  return Array.from(new Set(dates)).join(", ");
};

const makeBlankRow = () => ({ particulars: "", amount: "" });
const makeBlankTx = () => ({
  bno: "",
  party: "",
  partySub: "",
  amount: "",
  payment: "",
  tag: "",
  clt: "",
  collectedCash: 0,
  isAdvanceOnly: false,
});

export default function DailyCashbook() {
  const { appUser } = useAuth();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>("");

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Manual States
  const [yesterdayCash, setYesterdayCash] = useState<string>("");
  const [cashInOut, setCashInOut] = useState([makeBlankRow(), makeBlankRow()]);
  const [expenses, setExpenses] = useState([makeBlankRow(), makeBlankRow()]);
  const [denominations, setDenominations] = useState<Denominations>({ ...EMPTY_DENOMINATIONS });

  // Auto-Fetched States
  const [transactions, setTransactions] = useState<any[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});

  const isManagerOrOwner = appUser?.role === "owner" || appUser?.role === "manager";

  useEffect(() => {
    if (!appUser?.company_id) return;
    const fetchLocations = async () => {
      const { data } = await supabase.from("warehouses").select("*").eq("company_id", appUser.company_id);
      if (data) {
        setWarehouses(data);
        if (!isManagerOrOwner && appUser?.warehouse_id) {
          setSelectedLocation(appUser.warehouse_id);
        } else if (data.length > 0) {
          setSelectedLocation(data[0].id);
        }
      }
    };
    fetchLocations();
  }, [appUser, isManagerOrOwner]);

  useEffect(() => {
    if (selectedLocation && date) {
      fetchCashbookData();
    }
  }, [selectedLocation, date]);

  const fetchCashbookData = async () => {
    setIsLoading(true);
    try {
      const startOfDay = `${date}T00:00:00+05:30`;
      const endOfDay = `${date}T23:59:59.999+05:30`;

      const isCancelledOrVoid = (status?: string | null) => {
        const s = String(status || "").trim().toUpperCase();
        return s === "CANCELLED" || s === "CANCELED" || s === "VOID" || s === "VOIDED";
      };

      // 1. Fetch Auto-Transactions (Invoices) including advance_history & exchange_value
      const { data: invData, error: invErr } = await supabase
        .from("invoices")
        .select(
          `
          invoice_number, final_total, exchange_value, advance_adjusted, advance_history,
          kitty_payment, wallet_payment, payment_mode, split_payments, voucher_code,
          voucher_discount, status,
          customers(full_name),
          invoice_items(
            inventory_items(barcode, sku_reference)
          )
          `
        )
        .eq("warehouse_id", selectedLocation)
        .gte("created_at", startOfDay)
        .lte("created_at", endOfDay);

      if (invErr) {
        console.error("Invoices Fetch Error:", invErr.message, invErr.code);
      }

      const activeInvoices = (invData || []).filter((i: any) => !isCancelledOrVoid(i.status));

      // 2A. Fetch Custom Order Payments collected TODAY
      const { data: rawOrdPayments, error: ordErr } = await supabase
        .from("custom_order_payments")
        .select("*")
        .gte("payment_date", startOfDay)
        .lte("payment_date", endOfDay)
        .gt("amount", 0);

      if (ordErr) {
        console.error("Order Payments Fetch Error:", ordErr.message, ordErr.code, ordErr.details);
      }

      let ordPayData: any[] = [];
      const paidOrderIdsToday = new Set<string>();

      if (rawOrdPayments && rawOrdPayments.length > 0) {
        const orderIds = Array.from(
          new Set(rawOrdPayments.map((p: any) => p.custom_order_id || p.order_id).filter(Boolean))
        );

        if (orderIds.length > 0) {
          const { data: matchedOrders, error: matchErr } = await supabase
            .from("custom_orders")
            .select("id, order_number, origin_warehouse_id, status, voucher_code, voucher_amount, advance_paid")
            .in("id", orderIds)
            .eq("origin_warehouse_id", selectedLocation);

          if (matchErr) {
            console.error("Matched Custom Orders Error:", matchErr.message, matchErr.code);
          }

          const orderMap = Object.fromEntries(
            (matchedOrders || [])
              .filter((o: any) => !isCancelledOrVoid(o.status))
              .map((o: any) => [o.id, o])
          );

          rawOrdPayments.forEach((p: any) => {
            const linkedId = p.custom_order_id || p.order_id;
            if (linkedId && orderMap[linkedId]) {
              paidOrderIdsToday.add(linkedId);
              ordPayData.push({ ...p, custom_orders: orderMap[linkedId] });
            }
          });
        }
      }

      // 2B. Fallback: Custom Orders created TODAY with advance_paid > 0
      const { data: directOrdersToday, error: directOrdErr } = await supabase
        .from("custom_orders")
        .select("id, order_number, origin_warehouse_id, status, voucher_code, voucher_amount, advance_paid")
        .eq("origin_warehouse_id", selectedLocation)
        .gte("created_at", startOfDay)
        .lte("created_at", endOfDay)
        .gt("advance_paid", 0);

      if (directOrdErr) {
        console.error("Direct Custom Orders Error:", directOrdErr.message, directOrdErr.code);
      }

      (directOrdersToday || [])
        .filter((o: any) => !isCancelledOrVoid(o.status) && !paidOrderIdsToday.has(o.id))
        .forEach((o: any) => {
          ordPayData.push({
            id: `fallback-${o.id}`,
            amount: o.advance_paid,
            payment_mode: "CASH",
            custom_orders: o,
          });
        });

      // 3. Fetch Harvesting Plan (HP) / Kitty Installments
      const { data: kittyData, error: kittyErr } = await supabase
        .from("kitty_installments")
        .select(`
          amount_paid,
          payment_mode,
          kitty_plans!inner(
            warehouse_id,
            customers(full_name)
          )
        `)
        .eq("kitty_plans.warehouse_id", selectedLocation)
        .gte("payment_date", startOfDay)
        .lte("payment_date", endOfDay);

      if (kittyErr) console.error("Kitty Fetch Error:", kittyErr.message, kittyErr.code);

      // 4. Resolve Voucher -> Distributor Name & Sales Executive Name
      const voucherCodes = Array.from(
        new Set(
          [
            ...(activeInvoices || []).map((i: any) => i.voucher_code),
            ...(ordPayData || []).map((p: any) => {
              const ord = Array.isArray(p.custom_orders) ? p.custom_orders[0] : p.custom_orders;
              return ord?.voucher_code;
            }),
          ]
            .filter((c): c is string => Boolean(c && c !== "ORD-VOUCHER"))
            .map((c) => c.trim())
        )
      );

      const voucherLookup: Record<string, { distributorName: string; salesExecName: string }> = {};

      if (voucherCodes.length > 0) {
        const { data: voucherRows } = await supabase
          .from("vouchers")
          .select("code, voucher_distributors(distributor_name), voucher_distributions(sales_executive_id)")
          .in("code", voucherCodes);

        const execIds = Array.from(
          new Set(
            (voucherRows || [])
              .map((v: any) => {
                const distObj = Array.isArray(v.voucher_distributions)
                  ? v.voucher_distributions[0]
                  : v.voucher_distributions;
                return distObj?.sales_executive_id;
              })
              .filter(Boolean)
          )
        );

        const execNameMap: Record<string, string> = {};
        if (execIds.length > 0) {
          const { data: profRows } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", execIds);
          (profRows || []).forEach((p: any) => {
            execNameMap[p.id] = p.full_name;
          });
        }

        (voucherRows || []).forEach((v: any) => {
          const distributorObj = Array.isArray(v.voucher_distributors)
            ? v.voucher_distributors[0]
            : v.voucher_distributors;
          const distObj = Array.isArray(v.voucher_distributions)
            ? v.voucher_distributions[0]
            : v.voucher_distributions;

          const distributorName = distributorObj?.distributor_name || "Voucher Customer";
          const salesExecName = distObj?.sales_executive_id ? execNameMap[distObj.sales_executive_id] || "" : "";
          voucherLookup[String(v.code).trim().toUpperCase()] = { distributorName, salesExecName };
        });
      }

      const resolveParty = (voucherCode?: string | null, voucherDiscount?: number | null) => {
        const cleanCode = voucherCode?.trim().toUpperCase();
        const isVoucherCustomer = Boolean(cleanCode) || Number(voucherDiscount || 0) > 0;
        if (!isVoucherCustomer) {
          return { party: "Walking Customer", partySub: "" };
        }
        const match = cleanCode ? voucherLookup[cleanCode] : null;
        return {
          party: match?.distributorName || "Voucher Customer",
          partySub: match?.salesExecName || "",
        };
      };

      const normalizeMode = (raw?: string | null) => {
        const upper = (raw || "CASH").toUpperCase();
        if (upper === "GPAY" || upper.includes("UPI")) return "UPI";
        if (upper.includes("CARD")) return "CARD";
        if (upper.includes("BANK")) return "BANK";
        return "CASH";
      };

      let parsedTx: any[] = [];
      let calcSummary: Record<string, number> = { CASH: 0, CARD: 0, UPI: 0, ADV: 0, EXCH: 0, HP: 0 };

      // Parse Invoices
      activeInvoices.forEach((inv: any) => {
        const { party, partySub } = resolveParty(inv.voucher_code, inv.voucher_discount);
        const advAdjusted = Number(inv.advance_adjusted || 0);
        const exchValue = Number(inv.exchange_value || 0);
        const kittyPay = Number(inv.kitty_payment || 0);
        const walletPay = Number(inv.wallet_payment || 0);
        const finalTotal = Number(inv.final_total || 0);
        const advDates = formatAdvanceDates(inv.advance_history);

        if (advAdjusted > 0) {
          calcSummary["ADV"] = (calcSummary["ADV"] || 0) + advAdjusted;
        }
        if (exchValue > 0) {
          calcSummary["EXCH"] = (calcSummary["EXCH"] || 0) + exchValue;
        }

        const breakupParts: string[] = [];
        let collectedToday = 0;
        let collectedCash = 0;

        if (inv.split_payments && Object.keys(inv.split_payments).length > 0) {
          Object.entries(inv.split_payments).forEach(([mode, amt]) => {
            const numAmt = Number(amt);
            if (numAmt > 0 && ["cash", "card", "upi", "bank"].includes(mode.toLowerCase())) {
              const finalMode = normalizeMode(mode);
              breakupParts.push(`${finalMode} ${numAmt.toLocaleString("en-IN")}`);
              collectedToday += numAmt;
              if (finalMode === "CASH") collectedCash += numAmt;
              calcSummary[finalMode] = (calcSummary[finalMode] || 0) + numAmt;
            }
          });
        } else {
          const netCollectedToday = Math.max(0, finalTotal - advAdjusted - kittyPay - walletPay);
          if (netCollectedToday > 0) {
            const finalMode = normalizeMode(inv.payment_mode);
            breakupParts.push(`${finalMode} ${netCollectedToday.toLocaleString("en-IN")}`);
            collectedToday = netCollectedToday;
            if (finalMode === "CASH") collectedCash = netCollectedToday;
            calcSummary[finalMode] = (calcSummary[finalMode] || 0) + netCollectedToday;
          }
        }

        if (exchValue > 0) {
          breakupParts.push(`EXCH ${exchValue.toLocaleString("en-IN")}`);
        }
        if (advAdjusted > 0) {
          const dateSuffix = advDates ? ` (${advDates})` : "";
          breakupParts.push(`ADV ${advAdjusted.toLocaleString("en-IN")}${dateSuffix}`);
        }
        if (kittyPay > 0) {
          breakupParts.push(`HP ${kittyPay.toLocaleString("en-IN")}`);
        }
        if (walletPay > 0) {
          breakupParts.push(`WALLET ${walletPay.toLocaleString("en-IN")}`);
        }

        const paymentLabel = breakupParts.length > 0 ? breakupParts.join(" + ") : "CASH 0";
        const grossBillAmount = finalTotal + exchValue;

        const rawItems = Array.isArray(inv.invoice_items) ? inv.invoice_items : [];
        const tagNumbers = Array.from(
          new Set(
            rawItems
              .map((item: any) => {
                const invObj = Array.isArray(item.inventory_items)
                  ? item.inventory_items[0]
                  : item.inventory_items;
                return invObj?.barcode || invObj?.sku_reference;
              })
              .filter(Boolean)
          )
        );
        const actualTagString = tagNumbers.length > 0 ? tagNumbers.join(", ") : "SALE";
        parsedTx.push({
          bno: inv.invoice_number,
          party,
          partySub,
          amount: grossBillAmount,
          payment: paymentLabel,
          collectedCash,
          tag: actualTagString,
          clt: "SI",
          isAdvanceOnly: collectedToday === 0 && exchValue === 0 && advAdjusted > 0,
        });
      });

      // Parse Custom Order Payments
      ordPayData?.forEach((p: any) => {
        const ord = Array.isArray(p.custom_orders) ? p.custom_orders[0] : p.custom_orders;
        if (!ord) return;

        const numAmt = Number(p.amount) || 0;
        if (numAmt <= 0) return;

        const { party, partySub } = resolveParty(ord.voucher_code, ord.voucher_amount);
        const finalMode = normalizeMode(p.payment_mode);

        parsedTx.push({
          bno: ord.order_number,
          party,
          partySub,
          amount: numAmt,
          payment: finalMode,
          collectedCash: finalMode === "CASH" ? numAmt : 0,
          tag: "ORD",
          clt: "ORD",
          isAdvanceOnly: false,
        });
        calcSummary[finalMode] = (calcSummary[finalMode] || 0) + numAmt;
      });

      // Parse Kitty Installments (HP)
      kittyData?.forEach((kit: any) => {
        const numAmt = Number(kit.amount_paid);
        const partyName = (kit.kitty_plans?.customers as any)?.full_name || "Walking Customer";
        const finalMode = normalizeMode(kit.payment_mode);

        parsedTx.push({
          bno: "KITTY",
          party: partyName,
          partySub: "",
          amount: numAmt,
          payment: finalMode,
          collectedCash: finalMode === "CASH" ? numAmt : 0,
          tag: "HP",
          clt: "KIT",
          isAdvanceOnly: false,
        });

        calcSummary["HP"] = (calcSummary["HP"] || 0) + numAmt;
      });

      // 5. Fetch Manual Cashbook Entries & Saved Party Overrides
      const { data: cbData } = await supabase
        .from("daily_cashbooks")
        .select("*")
        .eq("warehouse_id", selectedLocation)
        .eq("record_date", date)
        .maybeSingle();

      if (cbData?.party_overrides && typeof cbData.party_overrides === "object") {
        const overrides = cbData.party_overrides as Record<string, string>;
        parsedTx = parsedTx.map((row, idx) => {
          const key = row.bno ? `${row.bno}__${row.payment}__${idx}` : "";
          return key && overrides[key] !== undefined ? { ...row, party: overrides[key] } : row;
        });
      }

      const minRows = Math.max(3, parsedTx.length + 2);
      while (parsedTx.length < minRows) {
        parsedTx.push(makeBlankTx());
      }

      setTransactions(parsedTx);
      setSummary(calcSummary);

      if (cbData) {
        setYesterdayCash(cbData.yesterday_cash?.toString() || "");
        setCashInOut([...(cbData.cash_in_out || []), makeBlankRow(), makeBlankRow()]);
        setExpenses([...(cbData.expenses || []), makeBlankRow(), makeBlankRow()]);
        setDenominations(normalizeDenominations(cbData.denominations));
      } else {
        setCashInOut([makeBlankRow(), makeBlankRow()]);
        setExpenses([makeBlankRow(), makeBlankRow()]);
        setDenominations({ ...EMPTY_DENOMINATIONS });

        const prevDate = new Date(date);
        prevDate.setDate(prevDate.getDate() - 1);
        const { data: prevCb } = await supabase
          .from("daily_cashbooks")
          .select("closing_balance")
          .eq("warehouse_id", selectedLocation)
          .eq("record_date", format(prevDate, "yyyy-MM-dd"))
          .maybeSingle();

        if (prevCb && prevCb.closing_balance != null) {
          setYesterdayCash(prevCb.closing_balance.toString());
        } else {
          setYesterdayCash("");
        }
      }
    } catch (error) {
      toast.error("Failed to load cashbook data.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- Dynamic Row Addition Handlers ---
  const addCashInOutRow = () => setCashInOut([...cashInOut, makeBlankRow()]);
  const addExpenseRow = () => setExpenses([...expenses, makeBlankRow()]);
  const addTransactionRow = () => setTransactions([...transactions, makeBlankTx()]);

  // --- Calculations ---
  const autoCashTxs = transactions.filter((t) => t.tag === "SALE" && (t.collectedCash || 0) > 0);
  const ordCashTxs = transactions.filter((t) => t.tag === "ORD" && t.payment === "CASH" && t.bno);
  const totalAutoCash =
    autoCashTxs.reduce((sum, tx) => sum + (Number(tx.collectedCash) || 0), 0) +
    ordCashTxs.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

  const numYesterdayCash = Number(yesterdayCash) || 0;
  const totalManualCash = cashInOut.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const totalExpense = expenses.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const totalDenominations = Object.entries(denominations).reduce(
    (sum, [note, pieces]) => sum + Number(note) * (Number(pieces) || 0),
    0
  );
  const totalTransactions = transactions.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  const totalCashInSum = totalAutoCash + totalManualCash;
  const closingBalance = numYesterdayCash + totalCashInSum - totalExpense;
  const diff = totalDenominations - closingBalance;

  const totalSale = (summary["CASH"] || 0) + (summary["CARD"] || 0) + (summary["UPI"] || 0);
  const overallFinalTotal =
    totalSale + (summary["ADV"] || 0) + (summary["EXCH"] || 0) + (summary["HP"] || 0);

  const handleSave = async () => {
    if (!selectedLocation || !appUser?.company_id) {
      return toast.error("Location or Company context missing.");
    }
    setIsSaving(true);
    try {
      const cleanDenoms = normalizeDenominations(denominations);

      const partyOverrides: Record<string, string> = {};
      transactions.forEach((row, idx) => {
        if (row.bno && row.party) {
          partyOverrides[`${row.bno}__${row.payment}__${idx}`] = row.party;
        }
      });

      const payload = {
        company_id: appUser.company_id,
        warehouse_id: selectedLocation,
        record_date: date,
        yesterday_cash: numYesterdayCash,
        closing_balance: closingBalance,
        cash_in_out: cashInOut.filter((r) => r.particulars || r.amount),
        expenses: expenses.filter((r) => r.particulars || r.amount),
        denominations: cleanDenoms,
        party_overrides: partyOverrides,
        created_by: appUser.id || appUser.user_id,
        updated_at: new Date().toISOString(),
      };

      const { data: savedRow, error } = await supabase
        .from("daily_cashbooks")
        .upsert(payload, { onConflict: "warehouse_id,record_date" })
        .select("id, denominations")
        .single();

      if (error) throw error;
      if (!savedRow) throw new Error("Save was blocked (check daily_cashbooks RLS policy).");

      setDenominations(normalizeDenominations(savedRow.denominations));
      toast.success("Cashbook saved successfully.");
    } catch (error: any) {
      console.error("Cashbook Save Error:", error);
      toast.error(`Save failed: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateArray = (setter: any, array: any[], index: number, field: string, value: string) => {
    const newArray = [...array];
    newArray[index] = { ...newArray[index], [field]: value };
    setter(newArray);
  };

  return (
    <div className="p-4 md:p-6 max-w-[1200px] mx-auto font-sans min-h-screen">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Select value={selectedLocation} onValueChange={setSelectedLocation} disabled={!isManagerOrOwner}>
            <SelectTrigger className="h-9 w-[220px] bg-white font-semibold">
              <Store className="w-4 h-4 mr-2 text-slate-500" />
              <SelectValue placeholder="Select Branch" />
            </SelectTrigger>
            <SelectContent>
              {warehouses.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={date}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDate(e.target.value)}
            className="h-9 w-[160px] font-semibold bg-white"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="h-9 font-bold flex-1 sm:flex-none"
            onClick={fetchCashbookData}
            disabled={isLoading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} /> Sync ERP
          </Button>
          <Button
            size="sm"
            className="h-9 font-bold bg-slate-900 text-white hover:bg-slate-800 flex-1 sm:flex-none"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />} Save Sheet
          </Button>
        </div>
      </div>

      {/* SPREADSHEET CONTAINER */}
      <div className="bg-white border-2 border-black overflow-x-auto text-[11px] sm:text-xs select-none shadow-sm">
        {/* SPREADSHEET TITLE ROW */}
        <div className="flex justify-center items-center font-bold p-1.5 border-b-2 border-black bg-[#fff2cc]">
          {format(new Date(date), "dd/MM/yyyy")}
        </div>

        {/* TOP SECTION: IN/OUT, EXPENSE, DENOMINATIONS */}
        <div className="flex flex-col lg:flex-row border-b-2 border-black items-stretch min-w-[800px]">
          {/* LEFT: YESTERDAY CASH + IN/OUT + EXPENSES */}
          <div className="flex-1 flex flex-col border-r-2 border-black">
            {/* Yesterday Cash Row */}
            <div className="flex border-b-2 border-black bg-white">
              <div className="w-[140px] font-bold p-1 border-r-2 border-black pl-2 flex items-center">YESTERDAY CASH</div>
              <div className="w-[120px] p-0 border-r-2 border-black">
                <SheetInput
                  type="number"
                  align="right"
                  value={yesterdayCash}
                  onChange={(e) => setYesterdayCash(e.target.value)}
                  className="bg-transparent font-bold text-blue-800"
                  placeholder="Manual Entry..."
                />
              </div>
              <div className="flex-1"></div>
            </div>

            <div className="flex flex-1">
              {/* CASH IN AND OUT */}
              <div className="flex-1 border-r-2 border-black flex flex-col">
                <div className="text-center font-bold border-b border-black bg-[#fff2cc] p-1">CASH IN AND OUT</div>

                {/* Auto-Calculated Cash Receipts Row */}
                <div className="flex border-b border-black bg-emerald-50">
                  <div className="w-8 border-r border-black flex items-center justify-center font-bold text-emerald-800">+</div>
                  <div className="flex-1 border-r border-black font-semibold text-emerald-800 py-1 px-1">
                    AUTO: TODAY'S CASH RECEIPTS
                  </div>
                  <div className="w-24 text-right font-mono font-bold text-emerald-800 py-1 pr-1">
                    {totalAutoCash.toLocaleString()}
                  </div>
                </div>

                <div className="flex flex-1 flex-col">
                  {/* Dynamic Auto Cash Transactions (Sales) */}
                  {autoCashTxs.map((tx, i) => (
                    <div key={`auto-sale-${i}`} className="flex border-b border-slate-300 bg-white min-h-[24px]">
                      <div className="w-8 border-r border-slate-300 flex items-center justify-center text-blue-600 font-bold"></div>
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          readOnly
                          value={tx.bno ? `Ref No: ${tx.bno}` : "Cash Receipt"}
                          className="text-blue-700 font-medium"
                        />
                      </div>
                      <div className="w-24">
                        <SheetInput readOnly type="number" align="right" value={tx.collectedCash} className="text-blue-700 font-medium" />
                      </div>
                    </div>
                  ))}

                  {/* Dynamic Auto Cash Transactions (Custom Orders) */}
                  {ordCashTxs.map((tx, i) => (
                    <div key={`auto-ord-${i}`} className="flex border-b border-slate-300 bg-white min-h-[24px]">
                      <div className="w-8 border-r border-slate-300 flex items-center justify-center text-blue-600 font-bold"></div>
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          readOnly
                          value={tx.bno ? `Ref No: ${tx.bno}` : "Order Cash"}
                          className="text-blue-700 font-medium"
                        />
                      </div>
                      <div className="w-24">
                        <SheetInput readOnly type="number" align="right" value={tx.amount} className="text-blue-700 font-medium" />
                      </div>
                    </div>
                  ))}

                  {/* Manual Cash In/Out Rows */}
                  {cashInOut.map((row, i) => (
                    <div key={`manual-${i}`} className="flex border-b border-slate-300 bg-white flex-1 min-h-[24px]">
                      <div className="w-8 border-r border-slate-300 flex items-center justify-center text-orange-500 font-bold">
                        {row.particulars || row.amount ? "−" : ""}
                      </div>
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          value={row.particulars}
                          onChange={(e) => handleUpdateArray(setCashInOut, cashInOut, i, "particulars", e.target.value)}
                        />
                      </div>
                      <div className="w-24">
                        <SheetInput
                          type="number"
                          align="right"
                          value={row.amount}
                          onChange={(e) => handleUpdateArray(setCashInOut, cashInOut, i, "amount", e.target.value)}
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    onClick={addCashInOutRow}
                    className="flex w-full justify-center items-center py-1 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b border-slate-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add Row
                  </button>
                </div>

                <div className="flex border-t-2 border-black font-bold">
                  <div className="w-8 bg-[#ffff00] border-r border-black flex items-center justify-center">-</div>
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffff00]">TOTAL BALANCE</div>
                  <div className="w-24 p-1 text-right font-mono bg-[#ffff00]">{closingBalance.toLocaleString()}</div>
                </div>
                <div className="flex border-t border-black font-bold">
                  <div className="w-8 bg-[#ffcccc] border-r border-black flex items-center justify-center">-</div>
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffcccc]">DIFF (Denom - Balance)</div>
                  <div className={`w-24 p-1 text-right font-mono ${diff !== 0 ? "text-red-600 bg-[#ffcccc]" : "bg-[#ffcccc]"}`}>
                    {diff.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* EXPENSE */}
              <div className="flex-[1.5] flex flex-col">
                <div className="text-center font-bold border-b border-black bg-[#fff2cc] p-1">EXPENSE</div>
                <div className="flex flex-1 flex-col">
                  {expenses.map((row, i) => (
                    <div key={i} className="flex border-b border-slate-300 bg-white flex-1 min-h-[24px]">
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          value={row.particulars}
                          onChange={(e) => handleUpdateArray(setExpenses, expenses, i, "particulars", e.target.value)}
                        />
                      </div>
                      <div className="w-24 border-r border-black">
                        <SheetInput
                          type="number"
                          align="right"
                          value={row.amount}
                          onChange={(e) => handleUpdateArray(setExpenses, expenses, i, "amount", e.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={addExpenseRow}
                    className="flex w-full justify-center items-center py-1 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b border-slate-300 transition-colors cursor-pointer border-r border-black"
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add Row
                  </button>
                </div>
                <div className="flex border-t-2 border-black font-bold mt-auto">
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffff00]">TOTAL EXPENSES</div>
                  <div className="w-24 p-1 text-right font-mono bg-[#ffff00] border-r border-black text-red-600">
                    {totalExpense.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: DENOMINATIONS */}
          <div className="w-full lg:w-[320px] flex flex-col bg-white">
            <div className="flex font-bold border-b border-black bg-[#fff2cc]">
              <div className="flex-1 p-1 text-center border-r border-black">NOTES</div>
              <div className="flex-1 p-1 text-center border-r border-black">PIECES</div>
              <div className="flex-1 p-1 text-center">VALUE</div>
            </div>
            {Object.keys(denominations)
              .sort((a, b) => Number(b) - Number(a))
              .map((noteKey) => {
                const note = noteKey as keyof Denominations;
                const pcs = Number(denominations[note]) || 0;
                const val = Number(note) * pcs;
                return (
                  <div key={note} className="flex border-b border-slate-300 min-h-[24px]">
                    <div className="flex-1 p-1 text-center font-bold border-r border-black bg-[#fff2cc]">{note}</div>
                    <div className="flex-1 border-r border-black bg-white">
                      <SheetInput
                        type="number"
                        align="center"
                        value={denominations[note] ?? ""}
                        onChange={(e) => setDenominations((prev) => ({ ...prev, [note]: e.target.value }))}
                      />
                    </div>
                    <div className="flex-1 p-1 text-right font-mono bg-white flex items-center justify-end pr-2">
                      {val > 0 ? val.toLocaleString() : "0"}
                    </div>
                  </div>
                );
              })}
            <div className="flex border-t-2 border-black font-bold mt-auto">
              <div className="w-[66.66%] p-1 text-left pl-2 border-r border-black bg-[#ffff00]">TOTAL</div>
              <div className="flex-1 p-1 text-right font-mono bg-white">{totalDenominations.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: TRANSACTIONS & SUMMARY */}
        <div className="flex flex-col lg:flex-row items-stretch min-w-[800px]">
          {/* TRANSACTIONS TABLE */}
          <div className="flex-[3] flex flex-col border-r-2 border-black">
            <div className="flex font-bold bg-[#ffff00] border-b-2 border-black">
              <div className="w-24 p-1 text-center border-r border-black">B.NO</div>
              <div className="flex-[2] p-1 text-center border-r border-black">PARTY NAME</div>
              <div className="w-24 p-1 text-center border-r border-black">AMOUNT</div>
              <div className="flex-[2.2] min-w-[170px] p-1 text-center border-r border-black">PAYMENT</div>
              <div className="w-28 p-1 text-center border-r border-black">TAG NO</div>
              <div className="w-16 p-1 text-center">CLT</div>
            </div>

            {transactions.map((row, i) => (
              <div
                key={i}
                className={`flex border-b border-slate-300 min-h-[24px] ${
                  row.isAdvanceOnly ? "bg-amber-50/70 italic" : "bg-[#fff2cc]/20"
                }`}
              >
                <div className="w-24 border-r border-black pl-1">
                  <SheetInput readOnly value={row.bno} className="font-bold text-blue-900" />
                </div>
                <div className="flex-[2] border-r border-black px-1 py-0.5 flex flex-col justify-center">
                  <SheetInput
                    value={row.party || ""}
                    onChange={(e) => handleUpdateArray(setTransactions, transactions, i, "party", e.target.value)}
                    className="font-bold text-blue-900 leading-tight"
                  />
                  {row.partySub && (
                    <span className="text-[9px] font-medium text-slate-500 leading-tight px-1">
                      Exec: {row.partySub}
                    </span>
                  )}
                </div>
                <div className="w-24 border-r border-black pr-1">
                  <SheetInput
                    readOnly
                    type="number"
                    align="right"
                    value={row.amount === 0 ? "0" : row.amount || ""}
                    className={`font-bold ${row.isAdvanceOnly ? "text-amber-700" : "text-blue-900"}`}
                  />
                </div>
                <div className="flex-[2.2] min-w-[170px] border-r border-black">
                  <SheetInput
                    readOnly
                    align="center"
                    value={row.payment}
                    className={`text-[10px] ${row.isAdvanceOnly ? "font-bold text-amber-700" : ""}`}
                  />
                </div>
                <div className="w-28 border-r border-black">
                  <SheetInput
                    align="center"
                    value={row.tag}
                    onChange={(e) => handleUpdateArray(setTransactions, transactions, i, "tag", e.target.value)}
                    className="text-[10px] font-mono"
                  />
                </div>
                <div className="w-16">
                  <SheetInput readOnly align="center" value={row.clt} />
                </div>
              </div>
            ))}

            <button
              onClick={addTransactionRow}
              className="flex w-full justify-center items-center py-1.5 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b-2 border-black transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3 mr-1" /> Add Row
            </button>

            <div className="flex font-bold h-8 mt-auto">
              <div className="w-24 border-r border-black bg-[#fff2cc]"></div>
              <div className="flex-[2] border-r border-black bg-[#fff2cc]"></div>
              <div className="w-24 p-1 text-right border-r border-black bg-[#ffff00] font-mono">
                {totalTransactions.toLocaleString()}
              </div>
              <div className="flex-[2.2] min-w-[170px] border-r border-black bg-[#fff2cc]"></div>
              <div className="w-28 border-r border-black bg-[#fff2cc]"></div>
              <div className="w-16 bg-[#fff2cc]"></div>
            </div>
          </div>

          {/* RIGHT BOTTOM SUMMARY */}
          <div className="w-[320px] flex flex-col justify-end">
            <div className="w-full flex">
              <div className="flex-1 border-r border-black"></div>
              <div className="w-[180px] border-2 border-black border-r-0 border-b-0 bg-[#fff2cc]/50">
                {["UPI", "CASH", "CARD"].map((type) => (
                  <div key={type} className="flex border-b border-black min-h-[24px]">
                    <div className="flex-1 p-1 border-r border-black font-bold text-center">{type}</div>
                    <div className="w-24 p-1 text-right font-mono font-bold bg-white flex items-center justify-end pr-1">
                      {(summary[type] || 0).toLocaleString()}
                    </div>
                  </div>
                ))}

                <div className="flex border-b-2 border-black font-bold min-h-[24px]">
                  <div className="flex-1 p-1 border-r border-black text-center bg-[#ffff00]">TOTAL SALE</div>
                  <div className="w-24 p-1 text-right font-mono bg-[#ffff00] flex items-center justify-end pr-1">
                    {totalSale.toLocaleString()}
                  </div>
                </div>

                {["ADV", "EXCH", "HP"].map((type) => (
                  <div key={type} className="flex border-b border-black min-h-[24px]">
                    <div className="flex-1 p-1 border-r border-black font-medium text-center">{type}</div>
                    <div className="w-24 p-1 text-right font-mono bg-white flex items-center justify-end pr-1">
                      {(summary[type] || 0).toLocaleString()}
                    </div>
                  </div>
                ))}

                <div className="flex border-b-2 border-black font-bold min-h-[24px]">
                  <div className="flex-1 p-1 border-r border-black text-center bg-[#ffff00]">FINAL TOTAL</div>
                  <div className="w-24 p-1 text-right font-mono text-blue-900 bg-[#ffff00] flex items-center justify-end pr-1">
                    {overallFinalTotal.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}