"use client";

import React, { useState, useEffect, useMemo } from "react";
import { format } from "date-fns";
import {
  Save,
  RefreshCw,
  Store,
  Loader2,
  Plus,
  RotateCcw,
  Printer,
  Download,
  Trash2,
} from "lucide-react";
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
  title?: string;
}

const SheetInput = ({
  value,
  onChange,
  className = "",
  type = "text",
  align = "left",
  readOnly = false,
  placeholder = "",
  title = "",
}: SheetInputProps) => (
  <input
    type={type}
    value={value}
    onChange={onChange}
    readOnly={readOnly}
    placeholder={placeholder}
    title={title}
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

const getSaleCashAmount = (tx: any): number => {
  if (Number(tx.collectedCash) > 0) return Number(tx.collectedCash);
  const match = String(tx.payment || "").match(/\bCASH\s+([\d,]+(?:\.\d+)?)/i);
  return match ? Number(match[1].replace(/,/g, "")) : 0;
};

type CashFlowRow = {
  id: string;
  particulars: string;
  amount: string;
  sign: 1 | -1;
  isAuto?: boolean;
};

type TxRow = {
  key: string;
  bno: string;
  party: string;
  partySub: string;
  amount: string;
  payment: string;
  tag: string;
  clt: string;
  collectedCash: number;
  isAdvanceOnly: boolean;
  isManualRow?: boolean;
  edited?: boolean;
  original?: {
    bno: string;
    party: string;
    amount: string;
    payment: string;
    tag: string;
    clt: string;
  };
};

const makeBlankExpense = () => ({ particulars: "", amount: "" });
const makeBlankCashFlow = (sign: 1 | -1 = 1): CashFlowRow => ({
  id: `cf-${crypto.randomUUID().slice(0, 8)}`,
  particulars: "",
  amount: "",
  sign,
  isAuto: false,
});
const makeBlankTx = (): TxRow => ({
  key: `manual-${crypto.randomUUID().slice(0, 8)}`,
  bno: "",
  party: "",
  partySub: "",
  amount: "",
  payment: "",
  tag: "",
  clt: "",
  collectedCash: 0,
  isAdvanceOnly: false,
  isManualRow: true,
  edited: false,
});

const SUMMARY_KEYS = ["GPAY", "CASH", "CARD", "ADV", "HP", "GOLD", "OLD_PRD"] as const;
type SummaryKey = (typeof SUMMARY_KEYS)[number];

export default function DailyCashbook() {
  const { appUser } = useAuth();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>("");

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Manual & Ledger States
  const [yesterdayCash, setYesterdayCash] = useState<string>("");
  const [cashFlows, setCashFlows] = useState<CashFlowRow[]>([makeBlankCashFlow(-1), makeBlankCashFlow(-1)]);
  const [expenses, setExpenses] = useState([makeBlankExpense(), makeBlankExpense(), makeBlankExpense()]);
  const [denominations, setDenominations] = useState<Denominations>({ ...EMPTY_DENOMINATIONS });

  // Transactions & Summary
  const [transactions, setTransactions] = useState<TxRow[]>([]);
  const [summary, setSummary] = useState<Record<SummaryKey, number>>({
    GPAY: 0,
    CASH: 0,
    CARD: 0,
    ADV: 0,
    HP: 0,
    GOLD: 0,
    OLD_PRD: 0,
  });
  const [summaryOverrides, setSummaryOverrides] = useState<Partial<Record<SummaryKey, string>>>({});
  const [useManualSummary, setUseManualSummary] = useState(false);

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

      // 1. Fetch Invoices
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
      const { data: rawOrdPayments } = await supabase
        .from("custom_order_payments")
        .select("*")
        .gte("payment_date", startOfDay)
        .lte("payment_date", endOfDay)
        .gt("amount", 0);

      let ordPayData: any[] = [];
      const paidOrderIdsToday = new Set<string>();

      if (rawOrdPayments && rawOrdPayments.length > 0) {
        const orderIds = Array.from(
          new Set(rawOrdPayments.map((p: any) => p.custom_order_id || p.order_id).filter(Boolean))
        );

        if (orderIds.length > 0) {
          const { data: matchedOrders } = await supabase
            .from("custom_orders")
            .select("id, order_number, origin_warehouse_id, status, voucher_code, voucher_amount, advance_paid")
            .in("id", orderIds)
            .eq("origin_warehouse_id", selectedLocation);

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

      // 2B. Fallback: Custom Orders created TODAY
      const { data: directOrdersToday } = await supabase
        .from("custom_orders")
        .select("id, order_number, origin_warehouse_id, status, voucher_code, voucher_amount, advance_paid")
        .eq("origin_warehouse_id", selectedLocation)
        .gte("created_at", startOfDay)
        .lte("created_at", endOfDay)
        .gt("advance_paid", 0);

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

      // 3. Fetch Kitty Installments (HP)
      const { data: kittyData } = await supabase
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

      // 4. Resolve Vouchers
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
        if (!isVoucherCustomer) return { party: "Walking Customer", partySub: "" };
        const match = cleanCode ? voucherLookup[cleanCode] : null;
        return {
          party: match?.distributorName || "Voucher Customer",
          partySub: match?.salesExecName || "",
        };
      };

      const normalizeMode = (raw?: string | null): "CASH" | "CARD" | "GPAY" => {
        const upper = (raw || "CASH").toUpperCase();
        if (upper.includes("CARD")) return "CARD";
        if (upper === "GPAY" || upper.includes("UPI") || upper.includes("BANK")) return "GPAY";
        return "CASH";
      };

      let parsedTx: TxRow[] = [];
      const calcSummary: Record<SummaryKey, number> = {
        GPAY: 0,
        CASH: 0,
        CARD: 0,
        ADV: 0,
        HP: 0,
        GOLD: 0,
        OLD_PRD: 0,
      };

      // Parse Invoices
      activeInvoices.forEach((inv: any, idx: number) => {
        const { party, partySub } = resolveParty(inv.voucher_code, inv.voucher_discount);
        const advAdjusted = Number(inv.advance_adjusted || 0);
        const exchValue = Number(inv.exchange_value || 0);
        const kittyPay = Number(inv.kitty_payment || 0);
        const walletPay = Number(inv.wallet_payment || 0);
        const finalTotal = Number(inv.final_total || 0);
        const advDates = formatAdvanceDates(inv.advance_history);

        if (advAdjusted > 0) calcSummary.ADV += advAdjusted;
        if (exchValue > 0) calcSummary.GOLD += exchValue;

        const breakupParts: string[] = [];
        let collectedToday = 0;
        let collectedCash = 0;

        if (inv.split_payments && Object.keys(inv.split_payments).length > 0) {
          Object.entries(inv.split_payments).forEach(([mode, amt]) => {
            const numAmt = Number(amt);
            if (numAmt > 0 && ["cash", "card", "upi", "gpay", "bank"].includes(mode.toLowerCase())) {
              const finalMode = normalizeMode(mode);
              breakupParts.push(`${finalMode} ${numAmt.toLocaleString("en-IN")}`);
              collectedToday += numAmt;
              if (finalMode === "CASH") collectedCash += numAmt;
              calcSummary[finalMode] += numAmt;
            }
          });
        } else {
          const netCollectedToday = Math.max(0, finalTotal - advAdjusted - kittyPay - walletPay);
          if (netCollectedToday > 0) {
            const finalMode = normalizeMode(inv.payment_mode);
            breakupParts.push(`${finalMode} ${netCollectedToday.toLocaleString("en-IN")}`);
            collectedToday = netCollectedToday;
            if (finalMode === "CASH") collectedCash = netCollectedToday;
            calcSummary[finalMode] += netCollectedToday;
          }
        }

        if (exchValue > 0) breakupParts.push(`EXCH ${exchValue.toLocaleString("en-IN")}`);
        if (advAdjusted > 0) {
          breakupParts.push(`ADV ${advAdjusted.toLocaleString("en-IN")}${advDates ? ` (${advDates})` : ""}`);
        }
        if (kittyPay > 0) breakupParts.push(`HP ${kittyPay.toLocaleString("en-IN")}`);
        if (walletPay > 0) breakupParts.push(`WALLET ${walletPay.toLocaleString("en-IN")}`);

        const rawItems = Array.isArray(inv.invoice_items) ? inv.invoice_items : [];
        const tagNumbers = Array.from(
          new Set(
            rawItems
              .map((item: any) => {
                const invObj = Array.isArray(item.inventory_items) ? item.inventory_items[0] : item.inventory_items;
                return invObj?.barcode || invObj?.sku_reference;
              })
              .filter(Boolean)
          )
        );

        const grossBillAmount = finalTotal + exchValue;
        const orig = {
          bno: inv.invoice_number,
          party,
          amount: String(grossBillAmount),
          payment: breakupParts.length > 0 ? breakupParts.join(" + ") : "CASH 0",
          tag: tagNumbers.length > 0 ? tagNumbers.join(", ") : "SI",
          clt: "SI",
        };

        parsedTx.push({
          key: `inv-${inv.invoice_number}-${idx}`,
          ...orig,
          partySub,
          collectedCash,
          isAdvanceOnly: collectedToday === 0 && exchValue === 0 && advAdjusted > 0,
          original: orig,
        });
      });

      // Parse Custom Orders
      ordPayData?.forEach((p: any, idx: number) => {
        const ord = Array.isArray(p.custom_orders) ? p.custom_orders[0] : p.custom_orders;
        if (!ord) return;
        const numAmt = Number(p.amount) || 0;
        if (numAmt <= 0) return;

        const { party, partySub } = resolveParty(ord.voucher_code, ord.voucher_amount);
        const finalMode = normalizeMode(p.payment_mode);
        calcSummary[finalMode] += numAmt;

        const orig = {
          bno: ord.order_number,
          party,
          amount: String(numAmt),
          payment: finalMode,
          tag: "ORDER",
          clt: "ORD",
        };

        parsedTx.push({
          key: `ord-${ord.order_number}-${idx}`,
          ...orig,
          partySub,
          collectedCash: finalMode === "CASH" ? numAmt : 0,
          isAdvanceOnly: false,
          original: orig,
        });
      });

      // Parse Kitty (HP)
      kittyData?.forEach((kit: any, idx: number) => {
        const numAmt = Number(kit.amount_paid) || 0;
        const partyName = (kit.kitty_plans?.customers as any)?.full_name || "Walking Customer";
        const finalMode = normalizeMode(kit.payment_mode);
        calcSummary.HP += numAmt;

        const orig = {
          bno: "KITTY",
          party: partyName,
          amount: String(numAmt),
          payment: finalMode,
          tag: "HP",
          clt: "KIT",
        };

        parsedTx.push({
          key: `kit-${idx}`,
          ...orig,
          partySub: "",
          collectedCash: finalMode === "CASH" ? numAmt : 0,
          isAdvanceOnly: false,
          original: orig,
        });
      });

      // 5. Fetch Saved Cashbook
      const { data: cbData } = await supabase
        .from("daily_cashbooks")
        .select("*")
        .eq("warehouse_id", selectedLocation)
        .eq("record_date", date)
        .maybeSingle();

      // Apply saved overrides (supports both legacy party_overrides and full tx_edits)
      const txEdits: Record<string, Partial<TxRow>> =
        cbData?.tx_edits && typeof cbData.tx_edits === "object" ? cbData.tx_edits : {};
      const partyOverrides: Record<string, string> =
        cbData?.party_overrides && typeof cbData.party_overrides === "object" ? cbData.party_overrides : {};

      parsedTx = parsedTx.map((row, idx) => {
        const legacyKey = row.bno ? `${row.bno}__${row.payment}__${idx}` : "";
        const edit = txEdits[row.key] || txEdits[row.bno];
        if (edit) {
          return {
            ...row,
            bno: edit.bno ?? row.bno,
            party: edit.party ?? row.party,
            amount: edit.amount ?? row.amount,
            payment: edit.payment ?? row.payment,
            tag: edit.tag ?? row.tag,
            clt: edit.clt ?? row.clt,
            edited: true,
          };
        }
        if (legacyKey && partyOverrides[legacyKey] !== undefined) {
          return { ...row, party: partyOverrides[legacyKey], edited: true };
        }
        return row;
      });

      // Append any saved manual ledger rows
      const savedManualRows: TxRow[] = Array.isArray(cbData?.manual_transactions)
        ? cbData.manual_transactions.map((r: any, i: number) => ({
            key: r.key || `saved-manual-${i}`,
            bno: r.bno || "",
            party: r.party || "",
            partySub: "",
            amount: String(r.amount ?? ""),
            payment: r.payment || "",
            tag: r.tag || "",
            clt: r.clt || "",
            collectedCash: 0,
            isAdvanceOnly: false,
            isManualRow: true,
          }))
        : [];

      const combinedTx = [...parsedTx, ...savedManualRows];
      while (combinedTx.length < 5) combinedTx.push(makeBlankTx());

      setTransactions(combinedTx);
      setSummary(calcSummary);

      if (cbData) {
        setYesterdayCash(cbData.yesterday_cash?.toString() || "");
        const savedFlows: CashFlowRow[] = Array.isArray(cbData.cash_in_out)
          ? cbData.cash_in_out.map((r: any, i: number) => ({
              id: r.id || `cf-${i}`,
              particulars: r.particulars || "",
              amount: String(r.amount ?? ""),
              sign: r.sign === -1 ? -1 : 1,
              isAuto: false,
            }))
          : [];
        setCashFlows([...savedFlows, makeBlankCashFlow(-1), makeBlankCashFlow(-1)]);
        setExpenses([...(cbData.expenses || []), makeBlankExpense(), makeBlankExpense()]);
        setDenominations(normalizeDenominations(cbData.denominations));
        if (cbData.summary_overrides && typeof cbData.summary_overrides === "object") {
          setSummaryOverrides(cbData.summary_overrides);
          setUseManualSummary(Boolean(cbData.use_manual_summary));
        }
      } else {
        setCashFlows([makeBlankCashFlow(-1), makeBlankCashFlow(-1)]);
        setExpenses([makeBlankExpense(), makeBlankExpense()]);
        setDenominations({ ...EMPTY_DENOMINATIONS });
        setSummaryOverrides({});
        setUseManualSummary(false);

        const prevDate = new Date(date);
        prevDate.setDate(prevDate.getDate() - 1);
        const { data: prevCb } = await supabase
          .from("daily_cashbooks")
          .select("closing_balance")
          .eq("warehouse_id", selectedLocation)
          .eq("record_date", format(prevDate, "yyyy-MM-dd"))
          .maybeSingle();

        setYesterdayCash(prevCb?.closing_balance != null ? prevCb.closing_balance.toString() : "");
      }
    } catch {
      toast.error("Failed to load cashbook data.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- Auto Cash Receipts (matching Excel Cash In / Out) ---
  const autoCashRows = useMemo(() => {
    return transactions
      .filter((t) => t.bno && !t.isManualRow)
      .map((t) => {
        const cashAmt = t.clt === "ORD" ? (t.payment === "CASH" ? Number(t.amount) || 0 : 0) : getSaleCashAmount(t);
        return { key: t.key, bno: t.bno, clt: t.clt, cashAmt };
      })
      .filter((r) => r.cashAmt > 0);
  }, [transactions]);

  const totalAutoCash = autoCashRows.reduce((sum, r) => sum + r.cashAmt, 0);
  const numOpeningCash = Number(yesterdayCash) || 0;

  const manualCashFlowNet = cashFlows.reduce(
    (sum, r) => sum + (Number(r.amount) || 0) * (r.sign || 1),
    0
  );
  const totalCashIn = numOpeningCash + totalAutoCash + manualCashFlowNet;
  const totalExpense = expenses.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const expectedDrawerCash = totalCashIn - totalExpense;

  const totalDenominations = Object.entries(denominations).reduce(
    (sum, [note, pieces]) => sum + Number(note) * (Number(pieces) || 0),
    0
  );
  const diff = totalDenominations - expectedDrawerCash;

  const totalTransactions = transactions.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

  const effectiveSummary: Record<SummaryKey, number> = useMemo(() => {
    if (!useManualSummary) return summary;
    const out = { ...summary };
    SUMMARY_KEYS.forEach((k) => {
      if (summaryOverrides[k] !== undefined && summaryOverrides[k] !== "") {
        out[k] = Number(summaryOverrides[k]) || 0;
      }
    });
    return out;
  }, [summary, summaryOverrides, useManualSummary]);

  const totalTender = effectiveSummary.GPAY + effectiveSummary.CASH + effectiveSummary.CARD;
  const overallFinalTotal =
    totalTender + effectiveSummary.ADV + effectiveSummary.HP + effectiveSummary.GOLD + effectiveSummary.OLD_PRD;

  // --- Row Mutators ---
  const updateTxField = (index: number, field: keyof TxRow, value: string) => {
    setTransactions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value, edited: true };
      return next;
    });
  };

  const resetTxRow = (index: number) => {
    setTransactions((prev) => {
      const next = [...prev];
      const row = next[index];
      if (!row?.original) return prev;
      next[index] = { ...row, ...row.original, edited: false };
      return next;
    });
  };

  const deleteManualTxRow = (index: number) => {
    setTransactions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!selectedLocation || !appUser?.company_id) {
      return toast.error("Location or Company context missing.");
    }
    setIsSaving(true);
    try {
      const txEdits: Record<string, any> = {};
      const manualTransactions: any[] = [];
      const partyOverrides: Record<string, string> = {};

      transactions.forEach((row, idx) => {
        if (!row.bno && !row.party && !row.amount) return;
        if (row.isManualRow) {
          manualTransactions.push({
            key: row.key,
            bno: row.bno,
            party: row.party,
            amount: row.amount,
            payment: row.payment,
            tag: row.tag,
            clt: row.clt,
          });
        } else if (row.edited) {
          txEdits[row.key] = {
            bno: row.bno,
            party: row.party,
            amount: row.amount,
            payment: row.payment,
            tag: row.tag,
            clt: row.clt,
          };
          if (row.bno && row.party) {
            partyOverrides[`${row.bno}__${row.payment}__${idx}`] = row.party;
          }
        }
      });

      const payload: any = {
        company_id: appUser.company_id,
        warehouse_id: selectedLocation,
        record_date: date,
        yesterday_cash: numOpeningCash,
        closing_balance: expectedDrawerCash,
        cash_in_out: cashFlows
          .filter((r) => r.particulars || r.amount)
          .map((r) => ({ id: r.id, particulars: r.particulars, amount: r.amount, sign: r.sign })),
        expenses: expenses.filter((r) => r.particulars || r.amount),
        denominations: normalizeDenominations(denominations),
        party_overrides: partyOverrides,
        tx_edits: txEdits,
        manual_transactions: manualTransactions,
        summary_overrides: summaryOverrides,
        use_manual_summary: useManualSummary,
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
      toast.success("Cashbook saved with all edits.");
    } catch (error: any) {
      toast.error(`Save failed: ${error.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const exportCsv = () => {
    const lines = [
      ["B.NO", "PARTY NAME", "AMOUNT", "PAYMENT", "TAG NO", "CLT"].join(","),
      ...transactions
        .filter((t) => t.bno || t.party || t.amount)
        .map((t) =>
          [t.bno, t.party, t.amount, t.payment, t.tag, t.clt]
            .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
            .join(",")
        ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cashbook-${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };


  return (
    <div className="p-4 md:p-6 max-w-[1280px] mx-auto font-sans min-h-screen print:p-0 print:max-w-none print:min-h-0">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm;
          }
          html,
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          header,
          nav,
          aside,
          footer,
          [data-bottom-nav],
          .fixed.bottom-0,
          .fixed.top-0 {
            display: none !important;
          }
          input::placeholder {
            color: transparent !important;
          }
        }
      `}</style>

      {/* Header Controls */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select value={selectedLocation} onValueChange={setSelectedLocation} disabled={!isManagerOrOwner}>
            <SelectTrigger className="h-9 w-[210px] bg-white font-semibold">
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
            className="h-9 w-[155px] font-semibold bg-white"
          />
          <Button
            variant={useManualSummary ? "default" : "outline"}
            size="sm"
            className="h-9 text-xs font-semibold"
            onClick={() => setUseManualSummary((v) => !v)}
          >
            {useManualSummary ? "Summary: Manual Override" : "Summary: Auto (Editable)"}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-9 font-semibold" onClick={exportCsv}>
            <Download className="w-4 h-4 mr-1.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" className="h-9 font-semibold" onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-1.5" /> Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 font-bold"
            onClick={fetchCashbookData}
            disabled={isLoading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? "animate-spin" : ""}`} /> Sync ERP
          </Button>
          <Button
            size="sm"
            className="h-9 font-bold bg-slate-900 text-white hover:bg-slate-800"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Save className="w-4 h-4 mr-1.5" />}
            Save Sheet
          </Button>
        </div>
      </div>

      {/* SPREADSHEET */}
      <div className="bg-white border-2 border-black overflow-x-auto print:overflow-visible text-[11px] sm:text-xs print:text-[9px] shadow-sm print:shadow-none">
        <div className="flex justify-center items-center font-bold p-1.5 border-b-2 border-black bg-[#fff2cc]">
          {format(new Date(date), "dd/MM/yyyy")}
        </div>

        {/* TOP SECTION */}
        <div className="flex flex-col lg:flex-row print:flex-row border-b-2 border-black items-stretch min-w-[860px] print:min-w-0">
          <div className="flex-1 flex flex-col border-r-2 border-black">
            {/* Opening / Yesterday Cash */}
            <div className="flex border-b-2 border-black bg-white">
              <div className="w-[155px] print:w-[130px] font-bold p-1 border-r-2 border-black pl-2 flex items-center">
                YESTERDAY CASH
              </div>
              <div className="w-[130px] print:w-[100px] border-r-2 border-black">
                <SheetInput
                  type="number"
                  align="right"
                  value={yesterdayCash}
                  onChange={(e) => setYesterdayCash(e.target.value)}
                  className="font-bold text-blue-800"
                  placeholder="Opening..."
                />
              </div>
              <div className="flex-1 px-2 flex items-center text-[10px] print:text-[9px] text-slate-500">
                Cash In Total:{" "}
                <span className="font-mono font-bold text-slate-800 ml-1">{totalCashIn.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex flex-1">
              {/* CASH IN AND OUT */}
              <div className="flex-1 border-r-2 border-black flex flex-col">
                <div className="text-center font-bold border-b border-black bg-[#fff2cc] p-1">CASH IN AND OUT</div>

                <div className="flex border-b border-black bg-emerald-50">
                  <div className="w-8 print:w-5 border-r border-black flex items-center justify-center font-bold text-emerald-800">+</div>
                  <div className="flex-1 border-r border-black font-semibold text-emerald-800 py-1 px-1">
                    OPENING + AUTO CASH RECEIPTS
                  </div>
                  <div className="w-24 print:w-16 text-right font-mono font-bold text-emerald-800 py-1 pr-1">
                    {(numOpeningCash + totalAutoCash).toLocaleString()}
                  </div>
                </div>

                <div className="flex flex-1 flex-col">
                  {numOpeningCash > 0 && (
                    <div className="flex border-b border-slate-300 bg-slate-50/70 min-h-[24px] print:min-h-[18px]">
                      <div className="w-8 print:w-5 border-r border-slate-300 flex items-center justify-center font-bold text-slate-600">+</div>
                      <div className="flex-1 border-r border-slate-300 px-1 flex items-center font-medium text-slate-700">
                        OPENING
                      </div>
                      <div className="w-24 print:w-16 px-1 flex items-center justify-end font-mono text-slate-800">
                        {numOpeningCash.toLocaleString()}
                      </div>
                    </div>
                  )}

                  {autoCashRows.map((r) => (
                    <div key={r.key} className="flex border-b border-slate-300 bg-white min-h-[24px] print:min-h-[18px]">
                      <div className="w-8 print:w-5 border-r border-slate-300 flex items-center justify-center text-emerald-700 font-bold">+</div>
                      <div className="flex-1 border-r border-slate-300 px-1 flex items-center text-blue-700 font-medium">
                        {r.clt === "ORD" ? `${r.bno}(O)` : `B.NO.${r.bno}`}
                      </div>
                      <div className="w-24 print:w-16 px-1 flex items-center justify-end font-mono text-blue-700">
                        {r.cashAmt.toLocaleString()}
                      </div>
                    </div>
                  ))}

                  {cashFlows.map((row, i) => (
                    <div
                      key={row.id}
                      className={`flex border-b border-slate-300 bg-white min-h-[24px] print:min-h-[18px] ${
                        !row.particulars && !row.amount ? "print:hidden" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCashFlows((prev) => {
                            const next = [...prev];
                            next[i] = { ...next[i], sign: next[i].sign === 1 ? -1 : 1 };
                            return next;
                          })
                        }
                        title="Toggle + / −"
                        className={`w-8 print:w-5 border-r border-slate-300 flex items-center justify-center font-bold cursor-pointer ${
                          row.sign === 1 ? "text-emerald-700" : "text-orange-600"
                        }`}
                      >
                        {row.sign === 1 ? "+" : "−"}
                      </button>
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          value={row.particulars}
                          placeholder="Cash In / Out note..."
                          onChange={(e) =>
                            setCashFlows((prev) => {
                              const next = [...prev];
                              next[i] = { ...next[i], particulars: e.target.value };
                              return next;
                            })
                          }
                        />
                      </div>
                      <div className="w-24 print:w-16">
                        <SheetInput
                          type="number"
                          align="right"
                          value={row.amount}
                          onChange={(e) =>
                            setCashFlows((prev) => {
                              const next = [...prev];
                              next[i] = { ...next[i], amount: e.target.value };
                              return next;
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setCashFlows((prev) => [...prev, makeBlankCashFlow(-1)])}
                    className="flex w-full justify-center items-center py-1 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b border-slate-300 cursor-pointer print:hidden"
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add Row
                  </button>
                </div>

                <div className="flex border-t-2 border-black font-bold">
                  <div className="w-8 print:w-5 bg-[#ffff00] border-r border-black flex items-center justify-center">=</div>
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffff00]">BALANCE (IN − EXP)</div>
                  <div className="w-24 print:w-16 p-1 text-right font-mono bg-[#ffff00]">
                    {expectedDrawerCash.toLocaleString()}
                  </div>
                </div>
                <div className="flex border-t border-black font-bold">
                  <div className="w-8 print:w-5 bg-[#ffcccc] border-r border-black flex items-center justify-center">Δ</div>
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffcccc]">DIFF (Denom − Balance)</div>
                  <div
                    className={`w-24 print:w-16 p-1 text-right font-mono ${
                      diff === 0 ? "bg-emerald-100 text-emerald-800" : "bg-[#ffcccc] text-red-600"
                    }`}
                  >
                    {diff.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* EXPENSES */}
              <div className="flex-[1.5] flex flex-col">
                <div className="text-center font-bold border-b border-black bg-[#fff2cc] p-1">EXPENSES</div>
                <div className="flex flex-1 flex-col">
                  {expenses.map((row, i) => (
                    <div
                      key={i}
                      className={`flex border-b border-slate-300 bg-white min-h-[24px] print:min-h-[18px] ${
                        !row.particulars && !row.amount ? "print:hidden" : ""
                      }`}
                    >
                      <div className="flex-1 border-r border-slate-300">
                        <SheetInput
                          value={row.particulars}
                          placeholder="e.g. GIVEN TO PARESH SIR"
                          onChange={(e) =>
                            setExpenses((prev) => {
                              const next = [...prev];
                              next[i] = { ...next[i], particulars: e.target.value };
                              return next;
                            })
                          }
                        />
                      </div>
                      <div className="w-24 print:w-16 border-r border-black">
                        <SheetInput
                          type="number"
                          align="right"
                          value={row.amount}
                          onChange={(e) =>
                            setExpenses((prev) => {
                              const next = [...prev];
                              next[i] = { ...next[i], amount: e.target.value };
                              return next;
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setExpenses((prev) => [...prev, makeBlankExpense()])}
                    className="flex w-full justify-center items-center py-1 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b border-slate-300 cursor-pointer border-r border-black print:hidden"
                  >
                    <Plus className="w-3 h-3 mr-1" /> Add Row
                  </button>
                </div>
                <div className="flex border-t-2 border-black font-bold mt-auto">
                  <div className="flex-1 p-1 text-center border-r border-black bg-[#ffff00]">TOTAL EXPENSES</div>
                  <div className="w-24 print:w-16 p-1 text-right font-mono bg-[#ffff00] border-r border-black text-red-600">
                    {totalExpense.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* DENOMINATIONS */}
          <div className="w-full lg:w-[320px] print:w-[220px] shrink-0 flex flex-col bg-white">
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
                  <div key={note} className="flex border-b border-slate-300 min-h-[24px] print:min-h-[18px]">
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

        {/* BOTTOM SECTION: EDITABLE LEDGER + SUMMARY */}
        <div className="flex flex-col lg:flex-row print:flex-row items-stretch min-w-[860px] print:min-w-0 print:break-inside-avoid">
          <div className="flex-[3] flex flex-col border-r-2 border-black">
            <div className="flex font-bold bg-[#ffff00] border-b-2 border-black">
              <div className="w-24 print:w-20 p-1 text-center border-r border-black">B.NO</div>
              <div className="flex-[2] p-1 text-center border-r border-black">PARTY NAME</div>
              <div className="w-24 print:w-16 p-1 text-center border-r border-black">AMOUNT</div>
              <div className="flex-[2.2] min-w-[175px] print:min-w-[130px] p-1 text-center border-r border-black">PAYMENT</div>
              <div className="w-28 print:w-20 p-1 text-center border-r border-black">TAG NO</div>
              <div className="w-16 print:w-12 p-1 text-center border-r border-black print:border-r-0">CLT</div>
              <div className="w-12 p-1 text-center print:hidden">ACT</div>
            </div>

            {transactions.map((row, i) => (
              <div
                key={row.key}
                className={`flex border-b border-slate-300 min-h-[24px] print:min-h-[18px] ${
                  row.isAdvanceOnly
                    ? "bg-amber-50/80 italic"
                    : row.edited
                      ? "bg-sky-50/60"
                      : "bg-[#fff2cc]/20"
                } ${!row.bno && !row.party && !row.amount ? "print:hidden" : ""}`}
              >
                <div className="w-24 print:w-20 border-r border-black">
                  <SheetInput
                    value={row.bno}
                    onChange={(e) => updateTxField(i, "bno", e.target.value)}
                    className="font-bold text-blue-900"
                  />
                </div>
                <div className="flex-[2] border-r border-black px-0.5 flex flex-col justify-center">
                  <SheetInput
                    value={row.party}
                    onChange={(e) => updateTxField(i, "party", e.target.value)}
                    className="font-bold text-blue-900 leading-tight"
                  />
                  {row.partySub && (
                    <span className="text-[9px] font-medium text-slate-500 leading-tight px-1">
                      Exec: {row.partySub}
                    </span>
                  )}
                </div>
                <div className="w-24 print:w-16 border-r border-black">
                  <SheetInput
                    type="number"
                    align="right"
                    value={row.amount}
                    onChange={(e) => updateTxField(i, "amount", e.target.value)}
                    className={`font-bold ${row.isAdvanceOnly ? "text-amber-700" : "text-blue-900"}`}
                  />
                </div>
                <div className="flex-[2.2] min-w-[175px] print:min-w-[130px] border-r border-black">
                  <SheetInput
                    align="center"
                    value={row.payment}
                    onChange={(e) => updateTxField(i, "payment", e.target.value)}
                    className={`text-[10px] print:text-[8.5px] ${row.isAdvanceOnly ? "font-bold text-amber-700" : ""}`}
                  />
                </div>
                <div className="w-28 print:w-20 border-r border-black">
                  <SheetInput
                    align="center"
                    value={row.tag}
                    onChange={(e) => updateTxField(i, "tag", e.target.value)}
                    className="text-[10px] print:text-[8.5px] font-mono"
                  />
                </div>
                <div className="w-16 print:w-12 border-r border-black print:border-r-0">
                  <SheetInput
                    align="center"
                    value={row.clt}
                    onChange={(e) => updateTxField(i, "clt", e.target.value)}
                  />
                </div>
                <div className="w-12 flex items-center justify-center gap-1 print:hidden">
                  {row.isManualRow ? (
                    <button
                      type="button"
                      onClick={() => deleteManualTxRow(i)}
                      title="Remove row"
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : row.edited && row.original ? (
                    <button
                      type="button"
                      onClick={() => resetTxRow(i)}
                      title="Reset to ERP"
                      className="text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setTransactions((prev) => [...prev, makeBlankTx()])}
              className="flex w-full justify-center items-center py-1.5 text-[10px] text-slate-500 hover:text-blue-700 hover:bg-slate-50 border-b-2 border-black cursor-pointer print:hidden"
            >
              <Plus className="w-3 h-3 mr-1" /> Add Manual Row
            </button>

            <div className="flex font-bold h-8 print:h-6 mt-auto">
              <div className="w-24 print:w-20 border-r border-black bg-[#fff2cc]"></div>
              <div className="flex-[2] border-r border-black bg-[#fff2cc]"></div>
              <div className="w-24 print:w-16 p-1 text-right border-r border-black bg-[#ffff00] font-mono">
                {totalTransactions.toLocaleString()}
              </div>
              <div className="flex-[2.2] min-w-[175px] print:min-w-[130px] border-r border-black bg-[#fff2cc]"></div>
              <div className="w-28 print:w-20 border-r border-black bg-[#fff2cc]"></div>
              <div className="w-16 print:w-12 border-r border-black print:border-r-0 bg-[#fff2cc]"></div>
              <div className="w-12 bg-[#fff2cc] print:hidden"></div>
            </div>
          </div>

          {/* RIGHT SUMMARY */}
          <div className="w-[320px] print:w-[220px] shrink-0 flex flex-col justify-end">
            <div className="w-full flex">
              <div className="flex-1 border-r border-black print:hidden"></div>
              <div className="w-[195px] print:w-full border-2 border-black border-r-0 border-b-0 bg-[#fff2cc]/50">
                {(["GPAY", "CASH", "CARD"] as SummaryKey[]).map((type) => (
                  <div key={type} className="flex border-b border-black min-h-[24px] print:min-h-[18px]">
                    <div className="flex-1 p-1 border-r border-black font-bold text-center">{type}</div>
                    <div className="w-24 print:w-20 bg-white">
                      <SheetInput
                        type="number"
                        align="right"
                        readOnly={!useManualSummary}
                        value={useManualSummary ? (summaryOverrides[type] ?? effectiveSummary[type]) : effectiveSummary[type]}
                        onChange={(e) => setSummaryOverrides((prev) => ({ ...prev, [type]: e.target.value }))}
                        className="font-mono font-bold"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex border-b-2 border-black font-bold min-h-[24px] print:min-h-[18px]">
                  <div className="flex-1 p-1 border-r border-black text-center bg-[#ffff00]">TOTAL</div>
                  <div className="w-24 print:w-20 p-1 text-right font-mono bg-[#ffff00]">
                    {totalTender.toLocaleString()}
                  </div>
                </div>

                {(["ADV", "HP", "GOLD", "OLD_PRD"] as SummaryKey[]).map((type) => (
                  <div key={type} className="flex border-b border-black min-h-[24px] print:min-h-[18px]">
                    <div className="flex-1 p-1 border-r border-black font-medium text-center">
                      {type === "OLD_PRD" ? "OLD PRD" : type}
                    </div>
                    <div className="w-24 print:w-20 bg-white">
                      <SheetInput
                        type="number"
                        align="right"
                        readOnly={!useManualSummary}
                        value={useManualSummary ? (summaryOverrides[type] ?? effectiveSummary[type]) : effectiveSummary[type]}
                        onChange={(e) => setSummaryOverrides((prev) => ({ ...prev, [type]: e.target.value }))}
                        className="font-mono"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex border-b-2 border-black font-bold min-h-[24px] print:min-h-[18px]">
                  <div className="flex-1 p-1 border-r border-black text-center bg-[#ffff00]">TOTAL</div>
                  <div className="w-24 print:w-20 p-1 text-right font-mono text-blue-900 bg-[#ffff00]">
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