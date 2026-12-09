"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import * as XLSX from "xlsx";
import {
  PackageCheck,
  Printer,
  Loader2,
  RefreshCw,
  ChevronRight,
  ArrowLeft,
  Database,
  Inbox,
  Download,
  Share2,
  Trash2,
  X,
  AlertTriangle,
  Blocks,
  RotateCcw,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface VoucherBatch {
  id: string;
  batch_no: string;
  prefix: string;
  start_sequence?: number | string;
  end_sequence?: number | string;
  quantity: number;
  discount_value: number;
  printer_name: string;
  status:
    | "generated"
    | "sent_for_printing"
    | "received_from_printer"
    | "partially_received"
    | "deleted";
  created_at: string;
  received_at: string | null;
  cancel_reason?: string;
}

export default function BatchesPage() {
  const { toast } = useToast();
  const [batches, setBatches] = useState<VoucherBatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"active" | "deleted">("active");

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  // Delete Modal States
  const [batchToDelete, setBatchToDelete] = useState<VoucherBatch | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [validationWarning, setValidationWarning] = useState<string | null>(null);
  const [deleteProgress, setDeleteProgress] = useState(0);
  const [deleteStatusText, setDeleteStatusText] = useState("");
  const [retainedCount, setRetainedCount] = useState(0);

  // Receive / Partial Receive Modal States
  const [receiveModalBatch, setReceiveModalBatch] = useState<VoucherBatch | null>(null);
  const [receiveMode, setReceiveMode] = useState<"full" | "partial">("full");
  const [receiveStart, setReceiveStart] = useState("");
  const [receiveEnd, setReceiveEnd] = useState("");
  const [isReceiving, setIsReceiving] = useState(false);
  const [receiveProgress, setReceiveProgress] = useState("");
  const [pendingInBatchCount, setPendingInBatchCount] = useState<number | null>(null);

  // Reverse Ingestion Modal States
  const [reverseModalBatch, setReverseModalBatch] = useState<VoucherBatch | null>(null);
  const [isReversing, setIsReversing] = useState(false);
  const [reverseProgress, setReverseProgress] = useState("");
  // Per-batch received vs. next pending range stats
  const [batchRanges, setBatchRanges] = useState<
    Record<
      string,
      {
        receivedCount: number;
        receivedMin: string | null;
        receivedMax: string | null;
        pendingCount: number;
        pendingMin: string | null;
        pendingMax: string | null;
      }
    >
  >({});

  // Partial Reverse states
  const [reverseMode, setReverseMode] = useState<"full" | "partial">("full");
  const [reverseStart, setReverseStart] = useState("");
  const [reverseEnd, setReverseEnd] = useState("");
  const [reversibleInfo, setReversibleInfo] = useState<{
    count: number;
    minCode: string | null;
    maxCode: string | null;
  } | null>(null);

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://biillo-jewellery.vercel.app";

  const fetchBatches = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("voucher_batches")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setBatches(data || []);
      // Load received & next-pending ranges for partially_received batches
      const partialBatches = (data || []).filter(
        (b: VoucherBatch) => b.status === "partially_received"
      );

      if (partialBatches.length > 0) {
        const rangeEntries = await Promise.all(
          partialBatches.map(async (b: VoucherBatch) => {
            const [recCountRes, recMinRes, recMaxRes, penCountRes, penMinRes, penMaxRes] =
              await Promise.all([
                supabase
                  .from("vouchers")
                  .select("*", { count: "exact", head: true })
                  .eq("batch_id", b.id)
                  .neq("status", "pending_print"),
                supabase
                  .from("vouchers")
                  .select("code")
                  .eq("batch_id", b.id)
                  .neq("status", "pending_print")
                  .order("code", { ascending: true })
                  .limit(1)
                  .maybeSingle(),
                supabase
                  .from("vouchers")
                  .select("code")
                  .eq("batch_id", b.id)
                  .neq("status", "pending_print")
                  .order("code", { ascending: false })
                  .limit(1)
                  .maybeSingle(),
                supabase
                  .from("vouchers")
                  .select("*", { count: "exact", head: true })
                  .eq("batch_id", b.id)
                  .eq("status", "pending_print"),
                supabase
                  .from("vouchers")
                  .select("code")
                  .eq("batch_id", b.id)
                  .eq("status", "pending_print")
                  .order("code", { ascending: true })
                  .limit(1)
                  .maybeSingle(),
                supabase
                  .from("vouchers")
                  .select("code")
                  .eq("batch_id", b.id)
                  .eq("status", "pending_print")
                  .order("code", { ascending: false })
                  .limit(1)
                  .maybeSingle(),
              ]);

            return [
              b.id,
              {
                receivedCount: recCountRes.count ?? 0,
                receivedMin: recMinRes.data?.code ?? null,
                receivedMax: recMaxRes.data?.code ?? null,
                pendingCount: penCountRes.count ?? 0,
                pendingMin: penMinRes.data?.code ?? null,
                pendingMax: penMaxRes.data?.code ?? null,
              },
            ] as const;
          })
        );

        setBatchRanges(Object.fromEntries(rangeEntries));
      } else {
        setBatchRanges({});
      }
    } catch (error: any) {
      toast({
        title: "Database Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  const filteredBatches = batches.filter((batch) =>
    activeTab === "active"
      ? batch.status !== "deleted"
      : batch.status === "deleted"
  );

  // Helper: extract numeric suffix for accurate range comparison
  const extractSeqNum = (code: string, prefix: string) => {
    const clean = code.trim().toUpperCase();
    const pref = (prefix || "").trim().toUpperCase();
    const stripped =
      pref && clean.startsWith(pref) ? clean.slice(pref.length) : clean;
    const match = stripped.match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : null;
  };

  // --- 1. RECEIVE INVENTORY LOGIC (Chunked & Numeric-Safe for Partial) ---
  const handleOpenReceiveModal = async (batch: VoucherBatch) => {
    setReceiveModalBatch(batch);
    setReceiveMode("full");
    setReceiveProgress("");
    setPendingInBatchCount(null);

    // Fallback defaults
    setReceiveStart(
      `${batch.prefix}${String(batch.start_sequence ?? 1).padStart(4, "0")}`
    );
    setReceiveEnd(
      `${batch.prefix}${String(batch.end_sequence ?? batch.quantity).padStart(4, "0")}`
    );

    // Fetch exact pending count + first/last remaining pending codes from DB
    try {
      const [{ count }, { data: firstRow }, { data: lastRow }] =
        await Promise.all([
          supabase
            .from("vouchers")
            .select("*", { count: "exact", head: true })
            .eq("batch_id", batch.id)
            .eq("status", "pending_print"),
          supabase
            .from("vouchers")
            .select("code")
            .eq("batch_id", batch.id)
            .eq("status", "pending_print")
            .order("code", { ascending: true })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("vouchers")
            .select("code")
            .eq("batch_id", batch.id)
            .eq("status", "pending_print")
            .order("code", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

      setPendingInBatchCount(count ?? 0);
      if (firstRow?.code) setReceiveStart(firstRow.code);
      if (lastRow?.code) setReceiveEnd(lastRow.code);
    } catch (err) {
      console.error("Failed to prefill pending range:", err);
    }
  };

  const handleProcessReceive = async () => {
    if (!receiveModalBatch) return;

    setIsReceiving(true);
    setReceiveProgress("Fetching pending vouchers...");

    try {
      const cleanStart = receiveStart.trim().toUpperCase();
      const cleanEnd = receiveEnd.trim().toUpperCase();

      if (receiveMode === "partial" && (!cleanStart || !cleanEnd)) {
        throw new Error(
          "Start and End codes are required for partial receiving."
        );
      }

      // 1. Fetch all pending_print vouchers in this batch (paginated in 1000-row chunks)
      let pendingVouchers: { id: string; code: string }[] = [];
      let from = 0;
      const pageSize = 1000;

      while (true) {
        const { data, error } = await supabase
          .from("vouchers")
          .select("id, code")
          .eq("batch_id", receiveModalBatch.id)
          .eq("status", "pending_print")
          .range(from, from + pageSize - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;

        pendingVouchers.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (pendingVouchers.length === 0) {
        throw new Error("No pending_print vouchers left in this batch.");
      }

      // 2. Filter matching IDs for partial mode (numeric-safe comparison)
      let targetIds: string[] = [];

      if (receiveMode === "full") {
        targetIds = pendingVouchers.map((v) => v.id);
      } else {
        const startNum = extractSeqNum(cleanStart, receiveModalBatch.prefix);
        const endNum = extractSeqNum(cleanEnd, receiveModalBatch.prefix);

        if (startNum !== null && endNum !== null) {
          const minN = Math.min(startNum, endNum);
          const maxN = Math.max(startNum, endNum);
          targetIds = pendingVouchers
            .filter((v) => {
              const n = extractSeqNum(v.code, receiveModalBatch.prefix);
              return n !== null && n >= minN && n <= maxN;
            })
            .map((v) => v.id);
        } else {
          targetIds = pendingVouchers
            .filter((v) => {
              const c = v.code.trim().toUpperCase();
              return c >= cleanStart && c <= cleanEnd;
            })
            .map((v) => v.id);
        }
      }

      if (targetIds.length === 0) {
        throw new Error(
          `No pending vouchers matched range ${cleanStart} to ${cleanEnd}.`
        );
      }

      // 3. Update matched vouchers in safe 500-ID chunks so Supabase never times out
      const chunkSize = 500;
      for (let i = 0; i < targetIds.length; i += chunkSize) {
        const chunk = targetIds.slice(i, i + chunkSize);
        setReceiveProgress(
          `Ingesting ${Math.min(i + chunk.length, targetIds.length)} / ${targetIds.length}...`
        );

        const { error: updateErr } = await supabase
          .from("vouchers")
          .update({ status: "in_stock" })
          .in("id", chunk);

        if (updateErr) throw updateErr;
      }

      // 4. Update batch status based on remaining pending count
      const remainingPending = pendingVouchers.length - targetIds.length;
      const newBatchStatus =
        remainingPending <= 0 ? "received_from_printer" : "partially_received";

      const { error: batchError } = await supabase
        .from("voucher_batches")
        .update({
          status: newBatchStatus,
          received_at: new Date().toISOString(),
        })
        .eq("id", receiveModalBatch.id);

      if (batchError) throw batchError;

      toast({
        title: "Inventory Received",
        description: `${targetIds.length.toLocaleString()} vouchers marked as In Stock.${
          remainingPending > 0
            ? ` ${remainingPending.toLocaleString()} still pending.`
            : ""
        }`,
      });
      setReceiveModalBatch(null);
      fetchBatches();
    } catch (error: any) {
      console.error("Receive ingestion error:", error);
      toast({
        title: "Update Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsReceiving(false);
      setReceiveProgress("");
    }
  };

  const handleOpenReverseModal = async (batch: VoucherBatch) => {
    setReverseModalBatch(batch);
    setReverseMode("full");
    setReverseProgress("");
    setReversibleInfo(null);
    setReverseStart("");
    setReverseEnd("");

    try {
      const [{ count }, { data: minRow }, { data: maxRow }] = await Promise.all([
        supabase
          .from("vouchers")
          .select("*", { count: "exact", head: true })
          .eq("batch_id", batch.id)
          .eq("status", "in_stock"),
        supabase
          .from("vouchers")
          .select("code")
          .eq("batch_id", batch.id)
          .eq("status", "in_stock")
          .order("code", { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("vouchers")
          .select("code")
          .eq("batch_id", batch.id)
          .eq("status", "in_stock")
          .order("code", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      setReversibleInfo({
        count: count ?? 0,
        minCode: minRow?.code ?? null,
        maxCode: maxRow?.code ?? null,
      });

      if (minRow?.code) setReverseStart(minRow.code);
      if (maxRow?.code) setReverseEnd(maxRow.code);
    } catch (err) {
      console.error("Failed to fetch reversible range:", err);
    }
  };

  // --- 1B. REVERSE INGESTION LOGIC ---
  const handleReverseIngestion = async () => {
    if (!reverseModalBatch) return;
    setIsReversing(true);
    setReverseProgress("Checking In Stock vouchers...");

    try {
      const cleanStart = reverseStart.trim().toUpperCase();
      const cleanEnd = reverseEnd.trim().toUpperCase();

      if (reverseMode === "partial" && (!cleanStart || !cleanEnd)) {
        throw new Error("Start and End codes are required for partial reverse.");
      }

      // 1. Fetch all untouched in_stock vouchers for this batch in chunks
      let inStockVouchers: { id: string; code: string }[] = [];
      let from = 0;
      const pageSize = 1000;

      while (true) {
        const { data, error } = await supabase
          .from("vouchers")
          .select("id, code")
          .eq("batch_id", reverseModalBatch.id)
          .eq("status", "in_stock")
          .range(from, from + pageSize - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;

        inStockVouchers.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      if (inStockVouchers.length === 0) {
        throw new Error(
          "No untouched 'in_stock' vouchers found to reverse (they may already be distributed or claimed)."
        );
      }

      // 2. Filter target IDs (full or partial numeric-safe range)
      let targetIds: string[] = [];
      if (reverseMode === "full") {
        targetIds = inStockVouchers.map((v) => v.id);
      } else {
        const startNum = extractSeqNum(cleanStart, reverseModalBatch.prefix);
        const endNum = extractSeqNum(cleanEnd, reverseModalBatch.prefix);

        if (startNum !== null && endNum !== null) {
          const minN = Math.min(startNum, endNum);
          const maxN = Math.max(startNum, endNum);
          targetIds = inStockVouchers
            .filter((v) => {
              const n = extractSeqNum(v.code, reverseModalBatch.prefix);
              return n !== null && n >= minN && n <= maxN;
            })
            .map((v) => v.id);
        } else {
          targetIds = inStockVouchers
            .filter((v) => {
              const c = v.code.trim().toUpperCase();
              return c >= cleanStart && c <= cleanEnd;
            })
            .map((v) => v.id);
        }
      }

      if (targetIds.length === 0) {
        throw new Error(
          `No untouched In Stock vouchers matched range ${cleanStart} to ${cleanEnd}.`
        );
      }

      // 3. Revert them to pending_print in 500-ID chunks
      const chunkSize = 500;
      for (let i = 0; i < targetIds.length; i += chunkSize) {
        const chunk = targetIds.slice(i, i + chunkSize);
        setReverseProgress(
          `Reverting ${Math.min(i + chunk.length, targetIds.length)} / ${targetIds.length}...`
        );

        const { error: revErr } = await supabase
          .from("vouchers")
          .update({ status: "pending_print" })
          .in("id", chunk);
        if (revErr) throw revErr;
      }

      // 4. Check if any vouchers in this batch are still not pending_print
      const { count: remainingActiveCount } = await supabase
        .from("vouchers")
        .select("*", { count: "exact", head: true })
        .eq("batch_id", reverseModalBatch.id)
        .neq("status", "pending_print");

      const revertedBatchStatus =
        (remainingActiveCount ?? 0) > 0
          ? "partially_received"
          : "sent_for_printing";

      const { error: batchErr } = await supabase
        .from("voucher_batches")
        .update({
          status: revertedBatchStatus,
          received_at:
            revertedBatchStatus === "sent_for_printing"
              ? null
              : reverseModalBatch.received_at,
        })
        .eq("id", reverseModalBatch.id);

      if (batchErr) throw batchErr;

      toast({
        title: "Ingestion Reversed",
        description: `${targetIds.length.toLocaleString()} vouchers moved back to Pending Print.`,
      });
      setReverseModalBatch(null);
      fetchBatches();
    } catch (error: any) {
      console.error("Reverse ingestion error:", error);
      toast({
        title: "Reverse Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsReversing(false);
      setReverseProgress("");
    }
  };

  // --- 2. EXPORT & SHARE LOGIC ---
  const handleExport = async (
    batch: VoucherBatch,
    mode: "download" | "share"
  ) => {
    setExportingId(batch.id);
    try {
      const { data: vouchers, error } = await supabase
        .from("vouchers")
        .select("code, discount_value, handling_fee, status, expiry_date")
        .eq("batch_id", batch.id)
        .order("code", { ascending: true });

      if (error) throw error;
      if (!vouchers || vouchers.length === 0)
        throw new Error("No vouchers found for this batch.");

      const exportData = vouchers.map((v, index) => ({
        "Sr No": index + 1,
        "Voucher Code": v.code,
        "Credit Value (₹)": v.discount_value,
        "Handling Fee (₹)": v.handling_fee,
        Status: v.status.toUpperCase(),
        "Initial Expiry": v.expiry_date || "N/A",
        "Batch Ref": batch.batch_no,
        "Claim URL": `${baseUrl}/claim?code=${v.code}`,
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, `Batch_${batch.batch_no}`);

      if (mode === "download") {
        XLSX.writeFile(workbook, `Voucher_Manifest_${batch.batch_no}.xlsx`);
        toast({
          title: "Download Complete",
          description: "Manifest has been saved to your device.",
        });
      } else if (mode === "share") {
        const excelBuffer = XLSX.write(workbook, {
          bookType: "xlsx",
          type: "array",
        });
        const file = new File(
          [excelBuffer],
          `Voucher_Manifest_${batch.batch_no}.xlsx`,
          {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }
        );

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Voucher Manifest - ${batch.batch_no}`,
            text: `Here is the secure Excel manifest for voucher batch ${batch.batch_no}.`,
          });
        } else {
          toast({
            title: "Not Supported",
            description:
              "Sharing files is not supported on this browser. Downloading instead...",
            variant: "destructive",
          });
          XLSX.writeFile(workbook, `Voucher_Manifest_${batch.batch_no}.xlsx`);
        }
      }
    } catch (error: any) {
      toast({
        title: "Export Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setExportingId(null);
    }
  };

  // --- 3. DELETE LOGIC ---
  const confirmDelete = async () => {
    if (!batchToDelete || !deleteReason.trim()) return;

    try {
      if (!validationWarning) {
        setIsDeleting(true);
        setDeleteStatusText("Checking voucher statuses...");

        const { count: claimedCount, error: checkError } = await supabase
          .from("vouchers")
          .select("*", { count: "exact", head: true })
          .eq("batch_id", batchToDelete.id)
          .in("status", ["claimed", "redeemed", "registered"]);

        if (checkError) throw checkError;

        if (claimedCount && claimedCount > 0) {
          setRetainedCount(claimedCount);
          setValidationWarning(
            `Found ${claimedCount} vouchers that are already claimed or registered. Proceeding will ONLY delete the remaining unused vouchers and void the batch. Proceed?`
          );
          setIsDeleting(false);
          return;
        }
      }

      setIsDeleting(true);
      setValidationWarning(null);
      setDeleteProgress(50);
      setDeleteStatusText("Erasing unused vouchers...");

      const { error: deleteError } = await supabase
        .from("vouchers")
        .delete()
        .eq("batch_id", batchToDelete.id)
        .in("status", ["pending_print", "in_stock", "sent_for_printing"]);

      if (deleteError) throw deleteError;

      const expectedDeletedCount = batchToDelete.quantity - retainedCount;
      setDeleteProgress(80);

      setDeleteStatusText("Writing audit trail...");

      const auditTrail =
        retainedCount > 0
          ? `[PARTIAL VOID] Deleted ${expectedDeletedCount} unused. Retained ${retainedCount} claimed. Reason: ${deleteReason}`
          : `[FULL VOID] All ${expectedDeletedCount} vouchers deleted. Reason: ${deleteReason}`;

      const { error: batchError } = await supabase
        .from("voucher_batches")
        .update({
          status: "deleted",
          cancel_reason: auditTrail,
        })
        .eq("id", batchToDelete.id);

      if (batchError) {
        await supabase
          .from("voucher_batches")
          .update({ cancel_reason: auditTrail })
          .eq("id", batchToDelete.id);
      }

      setDeleteProgress(100);
      setDeleteStatusText("Operation complete!");
      toast({
        title: "Ledger Updated",
        description: `Audit trail saved for batch ${batchToDelete.batch_no}.`,
      });

      setTimeout(() => {
        closeDeleteModal();
        fetchBatches();
      }, 1000);
    } catch (error: any) {
      toast({
        title: "Deletion Failed",
        description: error.message,
        variant: "destructive",
      });
      setIsDeleting(false);
    }
  };

  const closeDeleteModal = () => {
    setBatchToDelete(null);
    setValidationWarning(null);
    setDeleteReason("");
    setDeleteProgress(0);
    setDeleteStatusText("");
    setRetainedCount(0);
    setIsDeleting(false);
  };

  const getStatusBadge = (status: VoucherBatch["status"]) => {
    switch (status) {
      case "generated":
      case "sent_for_printing":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500/10 text-amber-600 border border-amber-500/20">
            Pending Print
          </span>
        );
      case "partially_received":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
            Partially Received
          </span>
        );
      case "received_from_printer":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            In Stock
          </span>
        );
      case "deleted":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-500/10 text-rose-600 border border-rose-500/20">
            Voided
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-secondary text-muted-foreground border border-border">
            {status}
          </span>
        );
    }
  };

  const TableSkeleton = () => (
    <div className="space-y-4 p-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center space-x-4 px-2 py-3 border-b border-border/50"
        >
          <Skeleton className="h-4 w-[120px] rounded-sm" />
          <Skeleton className="h-4 w-[100px] rounded-sm" />
          <Skeleton className="h-4 w-[60px] rounded-sm" />
          <div className="flex-1" />
          <Skeleton className="h-8 w-[200px] rounded-lg" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-muted/20 font-sans">
      <header className="sticky top-0 z-40 w-full bg-background/80 backdrop-blur-md border-b border-border px-4 h-14 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3 overflow-hidden">
          <Link href="/vouchers">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-lg hover:bg-secondary transition-colors"
            >
              <ArrowLeft className="h-4 w-4 text-muted-foreground" />
            </Button>
          </Link>

          <Separator orientation="vertical" className="h-5 bg-border hidden sm:block" />

          <nav className="flex items-center gap-1.5 text-sm whitespace-nowrap overflow-hidden">
            <Link
              href="/vouchers"
              className="text-muted-foreground hover:text-foreground transition-colors font-medium"
            >
              Vouchers
            </Link>
            <ChevronRight className="h-4 w-4 text-muted-foreground/50" />
            <span className="font-semibold text-foreground select-none">
              Manage Batches
            </span>

            <div className="ml-3 hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">
                Inventory Ops
              </span>
            </div>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground"
            onClick={fetchBatches}
          >
            <RefreshCw
              className={`h-4 w-4 sm:mr-2 ${isLoading ? "animate-spin text-primary" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Separator orientation="vertical" className="h-5 bg-border hidden sm:block" />
          <Button
            variant="outline"
            size="sm"
            className="h-9 text-xs font-bold px-4 rounded-lg bg-background shadow-sm hidden sm:flex"
          >
            <Database className="h-4 w-4 mr-2 text-primary" />
            Batch DB
          </Button>
        </div>
      </header>

      <main className="p-4 md:p-8 max-w-[1200px] w-full mx-auto space-y-6 animate-in fade-in duration-500">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Purchase Orders & Ingestion
            </h2>
            <p className="text-sm text-muted-foreground">
              Track physical voucher assets, manage manifests, and secure your
              inventory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
              <button
                onClick={() => setActiveTab("active")}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-all ${
                  activeTab === "active"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Active Ledger
              </button>
              <button
                onClick={() => setActiveTab("deleted")}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-all ${
                  activeTab === "deleted"
                    ? "bg-background shadow-sm text-rose-600"
                    : "text-muted-foreground hover:text-rose-600"
                }`}
              >
                Voided Log
              </button>
            </div>

            <Link href="/vouchers/generate">
              <Button
                size="sm"
                className="h-10 px-5 font-medium text-sm rounded-lg shadow-sm w-full sm:w-auto"
              >
                <Printer className="w-4 h-4 mr-2" />
                New Order
              </Button>
            </Link>
          </div>
        </div>

        <Card className="shadow-sm border-border overflow-hidden bg-card rounded-xl">
          <CardContent className="p-0">
            {isLoading ? (
              <TableSkeleton />
            ) : filteredBatches.length === 0 ? (
              <div className="text-center py-24 bg-muted/10">
                <div className="h-14 w-14 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                  <Inbox className="w-6 h-6 text-muted-foreground/50" />
                </div>
                <p className="text-sm font-medium text-muted-foreground">
                  {activeTab === "active"
                    ? "No active orders found in the ledger."
                    : "No voided batches in the log."}
                </p>
                {activeTab === "active" && (
                  <Link href="/vouchers/generate">
                    <Button
                      variant="link"
                      className="text-sm mt-1 text-primary font-medium"
                    >
                      Generate your first batch
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-secondary/30 border-b border-border">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="text-xs font-semibold text-muted-foreground px-6 h-11">
                        Batch Info
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-muted-foreground px-4 h-11">
                        Printer/Vendor
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-muted-foreground px-4 h-11 text-right">
                        Quantity
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-muted-foreground px-4 h-11 text-right">
                        Value
                      </TableHead>
                      <TableHead className="text-xs font-semibold text-muted-foreground px-4 h-11 text-center">
                        Status
                      </TableHead>
                      <TableHead className="px-6 h-11 text-right text-xs font-semibold text-muted-foreground">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredBatches.map((batch) => (
                      <TableRow
                        key={batch.id}
                        className={`hover:bg-secondary/20 transition-colors border-b border-border/50 last:border-0 ${
                          batch.status === "deleted" ? "bg-rose-500/5" : ""
                        }`}
                      >
                        <TableCell className="px-6 py-3.5">
                          <div className="flex flex-col">
                            <span className="font-mono font-bold text-sm text-foreground">
                              {batch.batch_no}
                            </span>
                            <span className="text-[11px] text-muted-foreground font-medium mt-0.5">
                              {format(new Date(batch.created_at), "MMM d, yyyy")} ·
                              Prefix:{" "}
                              <span className="font-mono text-foreground/80">
                                {batch.prefix}
                              </span>
                              {batch.start_sequence !== null &&
                                batch.end_sequence !== null &&
                                batch.start_sequence !== undefined && (
                                  <>
                                    {" "}
                                    · Seq:{" "}
                                    <span className="font-mono text-foreground/80">
                                      {String(batch.start_sequence).padStart(
                                        4,
                                        "0"
                                      )}{" "}
                                      -{" "}
                                      {String(batch.end_sequence).padStart(
                                        4,
                                        "0"
                                      )}
                                    </span>
                                  </>
                                )}
                            </span>
                            {batch.status === "partially_received" && batchRanges[batch.id] && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                {batchRanges[batch.id].receivedMin && (
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 font-semibold">
                                    Received: {batchRanges[batch.id].receivedMin} – {batchRanges[batch.id].receivedMax} ({batchRanges[batch.id].receivedCount.toLocaleString()})
                                  </span>
                                )}
                                {batchRanges[batch.id].pendingMin && (
                                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 border border-amber-500/20 font-semibold">
                                    Next: {batchRanges[batch.id].pendingMin} – {batchRanges[batch.id].pendingMax} ({batchRanges[batch.id].pendingCount.toLocaleString()})
                                  </span>
                                )}
                              </div>
                            )}

                            {batch.cancel_reason && (
                              <div className="mt-2 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1.5 rounded text-[11px] text-rose-600 font-semibold leading-tight shadow-sm">
                                {batch.cancel_reason}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-4">
                          <span className="text-sm text-foreground">
                            {batch.printer_name || "Self-Printed"}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 text-right">
                          <span className="text-sm font-medium text-foreground">
                            {batch.quantity.toLocaleString()}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 text-right">
                          <span className="text-sm font-semibold text-emerald-600">
                            ₹{batch.discount_value}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 text-center">
                          {getStatusBadge(batch.status)}
                        </TableCell>

                        <TableCell className="px-6">
                          <div className="flex items-center justify-end gap-2">
                            {batch.status !== "deleted" && (
                              <>
                                {(batch.status === "generated" ||
                                  batch.status === "sent_for_printing" ||
                                  batch.status === "partially_received") && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-secondary shadow-sm rounded-md transition-all text-primary"
                                    onClick={() => handleOpenReceiveModal(batch)}
                                    disabled={
                                      processingId === batch.id ||
                                      exportingId === batch.id
                                    }
                                  >
                                    {processingId === batch.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
                                    ) : (
                                      <PackageCheck className="h-3.5 w-3.5 mr-1.5" />
                                    )}
                                    Receive
                                  </Button>
                                )}

                                {(batch.status === "received_from_printer" ||
                                  batch.status === "partially_received") && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs font-medium bg-background border-amber-500/30 text-amber-600 hover:bg-amber-500/10 shadow-sm rounded-md"
                                    onClick={() => handleOpenReverseModal(batch)}
                                    title="Reverse untouched In-Stock vouchers back to Pending Print"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                                    Reverse
                                  </Button>
                                )}

                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-md text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10"
                                  onClick={() => handleExport(batch, "download")}
                                  disabled={exportingId === batch.id}
                                  title="Download Manifest"
                                >
                                  {exportingId === batch.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Download className="h-4 w-4" />
                                  )}
                                </Button>

                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-md text-muted-foreground hover:text-blue-600 hover:bg-blue-500/10"
                                  onClick={() => handleExport(batch, "share")}
                                  disabled={exportingId === batch.id}
                                  title="Share Manifest"
                                >
                                  <Share2 className="h-4 w-4" />
                                </Button>

                                <Separator orientation="vertical" className="h-4 mx-1" />

                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                                  onClick={() => setBatchToDelete(batch)}
                                  title="Void Batch"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* --- RECEIVE INVENTORY MODAL --- */}
      <Dialog
        open={!!receiveModalBatch}
        onOpenChange={(open) => !open && !isReceiving && setReceiveModalBatch(null)}
      >
        <DialogContent className="sm:max-w-md p-0 border-none shadow-2xl rounded-2xl bg-card overflow-hidden">
          <DialogHeader className="bg-primary/5 p-6 border-b border-border">
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-primary" /> Receive Inventory
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
              Move vouchers from {receiveModalBatch?.batch_no} into active stock
              {pendingInBatchCount !== null
                ? ` (${pendingInBatchCount.toLocaleString()} pending).`
                : "."}
            </DialogDescription>
          </DialogHeader>

          <div className="p-6 space-y-5">
            <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
              <button
                onClick={() => setReceiveMode("full")}
                disabled={isReceiving}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-all uppercase tracking-widest ${
                  receiveMode === "full"
                    ? "bg-background shadow-sm text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Full Batch
              </button>
              <button
                onClick={() => setReceiveMode("partial")}
                disabled={isReceiving}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-all uppercase tracking-widest ${
                  receiveMode === "partial"
                    ? "bg-background shadow-sm text-indigo-600"
                    : "text-muted-foreground hover:text-indigo-600"
                }`}
              >
                Partial Batch
              </button>
            </div>

            {receiveMode === "full" ? (
              <div className="bg-primary/5 border border-primary/20 p-4 rounded-xl text-center">
                <Blocks className="w-8 h-8 text-primary mx-auto mb-2 opacity-80" />
                <p className="text-sm font-semibold text-foreground">
                  Receive All Remaining Vouchers
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  This will mark all pending vouchers in this batch as In-Stock.
                </p>
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                <div className="bg-indigo-500/10 border border-indigo-500/20 p-3 rounded-lg flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <p className="text-[11px] font-medium text-indigo-800 leading-snug">
                    <strong className="block text-xs font-semibold text-indigo-900 mb-0.5">
                      Partial Receiving
                    </strong>
                    Enter the exact code sequence range that has physically
                    arrived from the printer.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="space-y-1.5 flex-1">
                    <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                      Start Code
                    </Label>
                    <Input
                      value={receiveStart}
                      onChange={(e) =>
                        setReceiveStart(e.target.value.toUpperCase())
                      }
                      disabled={isReceiving}
                      className="font-mono text-sm uppercase bg-background"
                      placeholder={`${receiveModalBatch?.prefix}0001`}
                    />
                  </div>
                  <span className="text-muted-foreground pt-5">to</span>
                  <div className="space-y-1.5 flex-1">
                    <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                      End Code
                    </Label>
                    <Input
                      value={receiveEnd}
                      onChange={(e) =>
                        setReceiveEnd(e.target.value.toUpperCase())
                      }
                      disabled={isReceiving}
                      className="font-mono text-sm uppercase bg-background"
                      placeholder={`${receiveModalBatch?.prefix}0500`}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="bg-secondary/50 p-4 border-t border-border">
            <Button
              variant="outline"
              className="rounded-xl text-xs font-bold uppercase tracking-widest"
              onClick={() => setReceiveModalBatch(null)}
              disabled={isReceiving}
            >
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs uppercase tracking-widest"
              onClick={handleProcessReceive}
              disabled={
                isReceiving ||
                (receiveMode === "partial" && (!receiveStart || !receiveEnd))
              }
            >
              {isReceiving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <PackageCheck className="w-4 h-4 mr-2" />
              )}
              {isReceiving ? receiveProgress || "Ingesting..." : "Confirm Ingestion"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

     {/* --- REVERSE INGESTION MODAL --- */}
     <Dialog
        open={!!reverseModalBatch}
        onOpenChange={(open) => !open && !isReversing && setReverseModalBatch(null)}
      >
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-amber-600 flex items-center gap-2">
              <RotateCcw className="w-4 h-4" /> Reverse Ingestion —{" "}
              {reverseModalBatch?.batch_no}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              Move untouched <strong>In Stock</strong> vouchers back to{" "}
              <strong>Pending Print</strong>. Distributed, registered, or
              redeemed vouchers will not be affected.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Warning Box showing exact reversible range */}
            <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-lg flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-[11px] text-amber-900 leading-snug">
                <strong className="block text-xs font-semibold mb-0.5">
                  Currently In Stock (Reversible)
                </strong>
                {reversibleInfo === null ? (
                  <span>Checking reversible range...</span>
                ) : reversibleInfo.count > 0 ? (
                  <span>
                    Range:{" "}
                    <strong className="font-mono">
                      {reversibleInfo.minCode} – {reversibleInfo.maxCode}
                    </strong>{" "}
                    ({reversibleInfo.count.toLocaleString()} vouchers)
                  </span>
                ) : (
                  <span>
                    No untouched In Stock vouchers available to reverse.
                  </span>
                )}
              </div>
            </div>

            <div className="flex bg-muted/50 p-1 rounded-lg border border-border">
              <button
                onClick={() => setReverseMode("full")}
                disabled={isReversing}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all uppercase tracking-wider ${
                  reverseMode === "full"
                    ? "bg-background shadow-sm text-amber-600"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Full Reverse
              </button>
              <button
                onClick={() => setReverseMode("partial")}
                disabled={isReversing}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all uppercase tracking-wider ${
                  reverseMode === "partial"
                    ? "bg-background shadow-sm text-amber-600"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Partial Reverse
              </button>
            </div>

            {reverseMode === "partial" && (
              <div className="flex items-center gap-3 animate-in fade-in slide-in-from-top-1">
                <div className="space-y-1 flex-1">
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    Start Code
                  </Label>
                  <Input
                    value={reverseStart}
                    onChange={(e) => setReverseStart(e.target.value.toUpperCase())}
                    disabled={isReversing}
                    className="font-mono text-sm uppercase bg-background"
                  />
                </div>
                <span className="text-muted-foreground pt-4">to</span>
                <div className="space-y-1 flex-1">
                  <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    End Code
                  </Label>
                  <Input
                    value={reverseEnd}
                    onChange={(e) => setReverseEnd(e.target.value.toUpperCase())}
                    disabled={isReversing}
                    className="font-mono text-sm uppercase bg-background"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="mt-2">
            <Button
              variant="outline"
              onClick={() => setReverseModalBatch(null)}
              disabled={isReversing}
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              onClick={handleReverseIngestion}
              disabled={
                isReversing ||
                !reversibleInfo ||
                reversibleInfo.count === 0 ||
                (reverseMode === "partial" && (!reverseStart || !reverseEnd))
              }
            >
              {isReversing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {isReversing ? reverseProgress || "Reversing..." : "Confirm Reverse"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- DELETE MODAL --- */}
      {batchToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <Card className="w-full max-w-md bg-card border-border shadow-2xl rounded-2xl overflow-hidden m-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-rose-500/5">
              <h3 className="text-lg font-bold text-rose-600 flex items-center gap-2">
                <Trash2 className="h-5 w-5" />
                Void Batch {batchToDelete.batch_no}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-md text-muted-foreground"
                onClick={closeDeleteModal}
                disabled={isDeleting}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                This action will mark the batch as{" "}
                <span className="font-bold text-foreground">Deleted</span> in the
                ledger and securely delete all {batchToDelete.quantity} physical
                vouchers from the database.
              </p>

              {validationWarning && (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 p-3.5 rounded-lg text-sm flex items-start gap-2.5 shadow-sm">
                  <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0 text-amber-600" />
                  <p className="font-medium leading-relaxed">
                    {validationWarning}
                  </p>
                </div>
              )}

              {isDeleting && (deleteProgress > 0 || deleteStatusText) && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex justify-between text-[11px] uppercase tracking-wider text-muted-foreground font-bold">
                    <span>{deleteStatusText}</span>
                    <span>{deleteProgress}%</span>
                  </div>
                  <div className="w-full bg-secondary rounded-full h-2 overflow-hidden shadow-inner">
                    <div
                      className="bg-rose-500 h-full transition-all duration-300 ease-out"
                      style={{ width: `${deleteProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2">
                <Label className="text-sm font-medium text-foreground">
                  Reason for voiding
                </Label>
                <Input
                  placeholder="e.g. Printing error, Lost in transit..."
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  disabled={isDeleting}
                  className="h-11 rounded-lg bg-background border-input focus-visible:ring-rose-500"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-border bg-secondary/30 flex justify-end gap-3">
              <Button
                variant="outline"
                className="rounded-lg h-10 px-4 font-semibold"
                onClick={closeDeleteModal}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="rounded-lg h-10 px-5 font-semibold bg-rose-600 hover:bg-rose-700 transition-all"
                onClick={confirmDelete}
                disabled={isDeleting || !deleteReason.trim()}
              >
                {isDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                {validationWarning ? "Delete Unused Vouchers" : "Confirm Void"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}