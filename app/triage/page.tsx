"use client"

import React, { useEffect, useState, useMemo, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/hooks/useAuth"
import { useStoreLocation } from "@/hooks/useStoreLocation"
import { supabase } from "@/lib/supabaseClient"
import { toast } from "sonner"
import { format } from "date-fns"

import {
  Undo2, Package, Search, CheckCircle2, Wrench, Clock, ShieldAlert,
  Loader2, RefreshCw, ChevronLeft, ChevronRight, Flame, Store, Activity,
  Truck, X, ArrowRightLeft, Eye, User, FileText, Gem, CalendarDays
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue
} from "@/components/ui/select"
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const INVENTORY_STATUSES = [
  { value: "in_stock", label: "In Stock" },
  { value: "in_vault", label: "In Vault" },
  { value: "transit", label: "In Transit" },
  { value: "received_at_ho", label: "Received at HO" },
  { value: "job_work_out", label: "Job Work Out" },
  { value: "pending_repair", label: "Pending Repair" },
  { value: "pending_melting", label: "Pending Melting" },
  { value: "melting", label: "Melting" },
  { value: "disputed", label: "Disputed" },
  { value: "written_off_lost", label: "Written Off / Lost" },
]

const REPAIR_STATUSES = [
  { value: "received_at_store", label: "Received at Store" },
  { value: "sent_to_ho", label: "Sent to HO" },
  { value: "in_repair", label: "In Repair" },
  { value: "fixed_ready_for_dispatch", label: "Ready for Dispatch / Pickup" },
  { value: "delivered", label: "Delivered" },
]

type TriageTab = "all" | "exchanges" | "buybacks" | "repairs"

interface TriageRow {
  rowKey: string
  sourceType: "exchange" | "buyback" | "repair"
  sourceId: string
  inventoryItemId: string | null
  barcode: string
  sku_reference: string | null
  item_category: string
  metal_type: string
  purity_karat: string
  purity_percent: number
  gross_weight_g: number
  net_weight_g: number
  total_stone_weight_cts: number
  total_stone_pieces: number
  diamond_shape: string | null
  diamond_color: string | null
  diamond_clarity: string | null
  warehouse_id: string
  origin_warehouse_id?: string | null
  status: string
  value: number
  notes: string
  reference_invoice_number: string | null
  customer_name: string | null
  customer_phone: string | null
  created_at: string
  updated_at: string | null
  expected_delivery_date: string | null
  audit_history: any[]
  is_external: boolean
  gross_value?: number
  deduction_amount?: number
  buyback_percent?: number
  net_refund?: number
  estimated_cost?: number
  actual_cost?: number
  advance_paid?: number
  labor_charges?: number
  issued_gold_g?: number
  issued_diamond_cts?: number
  condition_photo_url?: string | null
}

const getCategoryPrefix = (categoryStr: string) => {
  if (!categoryStr || categoryStr === "N/A") return "GEN"
  const cat = categoryStr.toUpperCase()

  // Smart mappings for common Indian jewelry terms
  if (cat.includes("RING") && cat.includes("LADIES")) return "LRG"
  if (cat.includes("RING") && (cat.includes("GENTS") || cat.includes("MEN"))) return "MRG"
  if (cat.includes("RING")) return "RNG"
  if (cat.includes("PENDANT")) return "PND"
  if (cat.includes("BANGLE")) return "BGL"
  if (cat.includes("BRACELET")) return "BRC"
  if (cat.includes("NECKLACE")) return "NCK"
  if (cat.includes("NOSE")) return "NSP"
  if (cat.includes("TOP") || cat.includes("EARRING")) return "EAR"
  if (cat.includes("TANMANIA")) return "TNM"

  // Fallback: Strip non-letters and take the first 3 letters
  return cat.replace(/[^A-Z]/g, "").substring(0, 3) || "GEN"
}

export default function ReturnsInboxPage() {
  const router = useRouter()
  const { appUser } = useAuth()
  const { isHQ, isLocked, selectedLocation, setSelectedLocation } = useStoreLocation()

  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([])
  const [allRows, setAllRows] = useState<TriageRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")

  // Tabs & Pagination
  const [activeTab, setActiveTab] = useState<TriageTab>("all")
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(50)

  // Detail Modal
  const [detailRow, setDetailRow] = useState<TriageRow | null>(null)

  // Bulk Selection States
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [isBulkStatusOpen, setIsBulkStatusOpen] = useState(false)
  const [bulkTargetStatus, setBulkTargetStatus] = useState("in_vault")
  const [bulkReason, setBulkReason] = useState("")
  const [isBulkProcessing, setIsBulkProcessing] = useState(false)

  // Single-Item Action Modal States
  const [actionItem, setActionItem] = useState<TriageRow | null>(null)
  const [actionType, setActionType] = useState<"restock" | "repair" | "melt" | "status" | null>(null)
  const [actionNotes, setActionNotes] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)

  const [newBarcode, setNewBarcode] = useState("")
  const [isGeneratingBarcode, setIsGeneratingBarcode] = useState(false)
  const [targetWarehouse, setTargetWarehouse] = useState("")
  const [targetStatus, setTargetStatus] = useState("in_vault")

  // Melt specific states
  const [activeGoldBatches, setActiveGoldBatches] = useState<any[]>([])
  const [activeDiamondLots, setActiveDiamondLots] = useState<any[]>([])
  const [selectedGoldBatch, setSelectedGoldBatch] = useState("new")
  const [selectedDiamondLot, setSelectedDiamondLot] = useState("new")

 

  const generateUniqueBarcode = useCallback(
    async (categoryStr?: string) => {
      if (!appUser?.company_id) return
      setIsGeneratingBarcode(true)
      try {
        const prefix = getCategoryPrefix(categoryStr || "Jewelry")

        const { data, error } = await supabase
          .from("inventory_items")
          .select("barcode")
          .ilike("barcode", `${prefix}-%`)
          .eq("company_id", appUser.company_id)
          .order("created_at", { ascending: false })
          .limit(500)

        if (error) throw error

        let nextSerial = 1000
        if (data && data.length > 0) {
          const numbers = data
            .map((row) => parseInt(String(row.barcode || "").split("-")[1], 10))
            .filter((num) => !isNaN(num))

          const maxNumber = numbers.length > 0 ? Math.max(...numbers) : 999
          nextSerial = maxNumber + 1
        }

        setNewBarcode(`${prefix}-${nextSerial}`)
      } catch (err: any) {
        toast.error(`Failed to generate barcode: ${err.message}`)
      } finally {
        setIsGeneratingBarcode(false)
      }
    },
    [appUser?.company_id]
  )

  useEffect(() => {
    const init = async () => {
      if (!appUser?.company_id) return
      const { data: whData } = await supabase
        .from("warehouses")
        .select("id, name")
        .eq("company_id", appUser.company_id)
        .eq("is_active", true)
        .order("name")

      if (whData) {
        setWarehouses(whData)
        if (!selectedLocation && isHQ && whData.length > 0) {
          setSelectedLocation("ALL")
        }
      }
    }
    init()
  }, [appUser, isHQ, selectedLocation, setSelectedLocation])

  const getWarehouseName = (wId?: string | null) =>
    wId ? warehouses.find((w) => w.id === wId)?.name || "Unknown Vault" : "N/A"

  const fetchTriageData = useCallback(async () => {
    if (!appUser?.company_id || !selectedLocation) return
    setLoading(true)
    try {
      let bbQuery = supabase
        .from("buybacks")
        .select(`
          *,
          customers ( full_name, phone ),
          invoices ( invoice_number ),
          buyback_items (
            id,
            inventory_item_id,
            barcode,
            inventory_items (
              id, barcode, sku_reference, item_category, metal_type, purity_karat, purity_percent,
              gross_weight_g, net_weight_g, total_stone_weight_cts, total_stone_pieces,
              diamond_shape, diamond_color, diamond_clarity, warehouse_id, status, audit_history
            )
          )
        `)
        .eq("company_id", appUser.company_id)
        .order("created_at", { ascending: false })

      let exQuery = supabase
        .from("exchange_ledger")
        .select(`
          *,
          customers ( full_name, phone ),
          invoices ( invoice_number ),
          inventory_items (
            id, barcode, sku_reference, item_category, metal_type, purity_karat, purity_percent,
            gross_weight_g, net_weight_g, total_stone_weight_cts, total_stone_pieces,
            diamond_shape, diamond_color, diamond_clarity, warehouse_id, status, audit_history
          )
        `)
        .eq("company_id", appUser.company_id)
        .order("created_at", { ascending: false })

      let repQuery = supabase
        .from("repair_tickets")
        .select(`
          *,
          customers ( full_name, phone )
        `)
        .eq("company_id", appUser.company_id)
        .order("created_at", { ascending: false })

      if (selectedLocation !== "ALL") {
        bbQuery = bbQuery.eq("warehouse_id", selectedLocation)
        exQuery = exQuery.eq("warehouse_id", selectedLocation)
        repQuery = repQuery.or(
          `current_warehouse_id.eq.${selectedLocation},origin_warehouse_id.eq.${selectedLocation}`
        )
      }

      const [bbRes, exRes, repRes] = await Promise.all([bbQuery, exQuery, repQuery])

      if (bbRes.error) console.error("Buybacks fetch error:", bbRes.error)
      if (exRes.error) console.error("Exchange ledger fetch error:", exRes.error)
      if (repRes.error) console.error("Repair tickets fetch error:", repRes.error)

      const normalized: TriageRow[] = []

      // 1. Normalize Buybacks & Buyback Items
      ;(bbRes.data || []).forEach((bb: any) => {
        const cust = Array.isArray(bb.customers) ? bb.customers[0] : bb.customers
        const invRefObj = Array.isArray(bb.invoices) ? bb.invoices[0] : bb.invoices
        const refInvNo = bb.reference_invoice_number || invRefObj?.invoice_number || null
        const linkedItems = Array.isArray(bb.buyback_items) ? bb.buyback_items : []

        if (linkedItems.length > 0) {
          linkedItems.forEach((bi: any) => {
            const inv = Array.isArray(bi.inventory_items)
              ? bi.inventory_items[0]
              : bi.inventory_items

            normalized.push({
              rowKey: `bb-item-${bi.id}`,
              sourceType: "buyback",
              sourceId: bb.id,
              inventoryItemId: bi.inventory_item_id || inv?.id || null,
              barcode: bi.barcode || inv?.barcode || refInvNo || "BUYBACK",
              sku_reference: inv?.sku_reference || null,
              item_category: inv?.item_category || bb.item_category || "Buyback Item",
              metal_type: inv?.metal_type || bb.metal_type || "Gold",
              purity_karat: inv?.purity_karat || bb.purity_karat || "22K",
              purity_percent: Number(inv?.purity_percent || bb.purity_percent || 91.6),
              gross_weight_g: Number(inv?.gross_weight_g ?? bb.gross_weight_g ?? 0),
              net_weight_g: Number(inv?.net_weight_g ?? bb.net_weight_g ?? 0),
              total_stone_weight_cts: Number(inv?.total_stone_weight_cts ?? bb.total_stone_weight_cts ?? 0),
              total_stone_pieces: Number(inv?.total_stone_pieces ?? 0),
              diamond_shape: inv?.diamond_shape || bb.diamond_shape || null,
              diamond_color: inv?.diamond_color || bb.diamond_color || null,
              diamond_clarity: inv?.diamond_clarity || bb.diamond_clarity || null,
              warehouse_id: inv?.warehouse_id || bb.warehouse_id,
              status: inv?.status || bb.status || "received",
              value: Number(bb.net_refund || bb.gross_value || 0),
              notes: bb.notes || "",
              reference_invoice_number: refInvNo,
              customer_name: cust?.full_name || null,
              customer_phone: cust?.phone || null,
              created_at: bb.created_at,
              updated_at: null,
              expected_delivery_date: null,
              audit_history: Array.isArray(inv?.audit_history) ? inv.audit_history : [],
              is_external: false,
              gross_value: Number(bb.gross_value || 0),
              deduction_amount: Number(bb.deduction_amount || 0),
              buyback_percent: Number(bb.buyback_percent || 100),
              net_refund: Number(bb.net_refund || 0),
            })
          })
        } else {
          normalized.push({
            rowKey: `bb-${bb.id}`,
            sourceType: "buyback",
            sourceId: bb.id,
            inventoryItemId: null,
            barcode: refInvNo || `BB-${bb.id.slice(0, 6).toUpperCase()}`,
            sku_reference: null,
            item_category: bb.item_category || "Old Gold",
            metal_type: bb.metal_type || "Gold",
            purity_karat: bb.purity_karat || "22K",
            purity_percent: Number(bb.purity_percent || 91.6),
            gross_weight_g: Number(bb.gross_weight_g || 0),
            net_weight_g: Number(bb.net_weight_g || 0),
            total_stone_weight_cts: Number(bb.total_stone_weight_cts || 0),
            total_stone_pieces: 0,
            diamond_shape: bb.diamond_shape || null,
            diamond_color: bb.diamond_color || null,
            diamond_clarity: bb.diamond_clarity || null,
            warehouse_id: bb.warehouse_id,
            status: bb.status || "received",
            value: Number(bb.net_refund || bb.gross_value || 0),
            notes: bb.notes || "",
            reference_invoice_number: refInvNo,
            customer_name: cust?.full_name || null,
            customer_phone: cust?.phone || null,
            created_at: bb.created_at,
            updated_at: null,
            expected_delivery_date: null,
            audit_history: [],
            is_external: true,
            gross_value: Number(bb.gross_value || 0),
            deduction_amount: Number(bb.deduction_amount || 0),
            buyback_percent: Number(bb.buyback_percent || 100),
            net_refund: Number(bb.net_refund || 0),
          })
        }
      })

      // 2. Normalize Exchange Ledger
      ;(exRes.data || []).forEach((ex: any) => {
        const cust = Array.isArray(ex.customers) ? ex.customers[0] : ex.customers
        const invRefObj = Array.isArray(ex.invoices) ? ex.invoices[0] : ex.invoices
        const inv = Array.isArray(ex.inventory_items)
          ? ex.inventory_items[0]
          : ex.inventory_items

        normalized.push({
          rowKey: `ex-${ex.id}`,
          sourceType: "exchange",
          sourceId: ex.id,
          inventoryItemId: ex.inventory_item_id || inv?.id || null,
          barcode: ex.barcode || inv?.barcode || `EX-${ex.id.slice(0, 6).toUpperCase()}`,
          sku_reference: inv?.sku_reference || null,
          item_category: inv?.item_category || "Exchanged Item",
          metal_type: inv?.metal_type || "Gold",
          purity_karat: inv?.purity_karat || "22K",
          purity_percent: Number(inv?.purity_percent || 91.6),
          gross_weight_g: Number(inv?.gross_weight_g || 0),
          net_weight_g: Number(inv?.net_weight_g || 0),
          total_stone_weight_cts: Number(inv?.total_stone_weight_cts || 0),
          total_stone_pieces: Number(inv?.total_stone_pieces || 0),
          diamond_shape: inv?.diamond_shape || null,
          diamond_color: inv?.diamond_color || null,
          diamond_clarity: inv?.diamond_clarity || null,
          warehouse_id: inv?.warehouse_id || ex.warehouse_id,
          status: inv?.status || "received",
          value: Number(ex.exchange_value || 0),
          notes: ex.notes || "",
          reference_invoice_number: invRefObj?.invoice_number || null,
          customer_name: cust?.full_name || null,
          customer_phone: cust?.phone || null,
          created_at: ex.created_at,
          updated_at: null,
          expected_delivery_date: null,
          audit_history: Array.isArray(inv?.audit_history) ? inv.audit_history : [],
          is_external: !ex.inventory_item_id,
        })
      })

      // 3. Normalize Repair Tickets
      ;(repRes.data || []).forEach((rep: any) => {
        const cust = Array.isArray(rep.customers) ? rep.customers[0] : rep.customers
        normalized.push({
          rowKey: `rep-${rep.id}`,
          sourceType: "repair",
          sourceId: rep.id,
          inventoryItemId: null,
          barcode: rep.ticket_number,
          sku_reference: null,
          item_category: rep.item_description || "Repair Item",
          metal_type: String(rep.purity || "").toLowerCase().includes("925") ? "Silver" : "Gold",
          purity_karat: rep.purity || "22K",
          purity_percent: 0,
          gross_weight_g: Number(rep.gross_weight_g || 0),
          net_weight_g: Number(rep.issued_gold_g || 0),
          total_stone_weight_cts: Number(rep.diamond_weight_cts || rep.issued_diamond_cts || 0),
          total_stone_pieces: 0,
          diamond_shape: rep.diamond_shape || null,
          diamond_color: rep.diamond_color || null,
          diamond_clarity: rep.diamond_clarity || null,
          warehouse_id: rep.current_warehouse_id || rep.origin_warehouse_id || "",
          origin_warehouse_id: rep.origin_warehouse_id || null,
          status: rep.status || "received_at_store",
          value: Number(rep.actual_cost || rep.estimated_cost || 0),
          notes: rep.defect_notes || "",
          reference_invoice_number: null,
          customer_name: cust?.full_name || null,
          customer_phone: cust?.phone || null,
          created_at: rep.created_at,
          updated_at: rep.updated_at || null,
          expected_delivery_date: rep.expected_delivery_date || null,
          audit_history: [],
          is_external: true,
          estimated_cost: Number(rep.estimated_cost || 0),
          actual_cost: Number(rep.actual_cost || 0),
          advance_paid: Number(rep.advance_paid || 0),
          labor_charges: Number(rep.labor_charges || 0),
          issued_gold_g: Number(rep.issued_gold_g || 0),
          issued_diamond_cts: Number(rep.issued_diamond_cts || 0),
          condition_photo_url: rep.condition_photo_url || null,
        })
      })

      normalized.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )

      setAllRows(normalized)
    } catch (err: any) {
      console.error("Triage fetch error:", err)
      toast.error(err.message || "Failed to load triage data.")
    } finally {
      setLoading(false)
    }
  }, [appUser?.company_id, selectedLocation])

  useEffect(() => {
    fetchTriageData()
  }, [fetchTriageData])

  // Search + Tab Filtering
  const searchFilteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allRows
    return allRows.filter(
      (r) =>
        r.barcode.toLowerCase().includes(q) ||
        (r.sku_reference || "").toLowerCase().includes(q) ||
        r.item_category.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        (r.reference_invoice_number || "").toLowerCase().includes(q) ||
        (r.customer_name || "").toLowerCase().includes(q) ||
        (r.customer_phone || "").toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
    )
  }, [allRows, search])

  const counts = useMemo(() => {
    let exchanges = 0
    let buybacks = 0
    let repairs = 0
    searchFilteredRows.forEach((r) => {
      if (r.sourceType === "exchange") exchanges++
      else if (r.sourceType === "buyback") buybacks++
      else repairs++
    })
    return { all: searchFilteredRows.length, exchanges, buybacks, repairs }
  }, [searchFilteredRows])

  const tabRows = useMemo(() => {
    if (activeTab === "exchanges") return searchFilteredRows.filter((r) => r.sourceType === "exchange")
    if (activeTab === "buybacks") return searchFilteredRows.filter((r) => r.sourceType === "buyback")
    if (activeTab === "repairs") return searchFilteredRows.filter((r) => r.sourceType === "repair")
    return searchFilteredRows
  }, [searchFilteredRows, activeTab])

  const paginatedRows = useMemo(() => {
    const start = page * pageSize
    return tabRows.slice(start, start + pageSize)
  }, [tabRows, page, pageSize])

  useEffect(() => {
    setPage(0)
    setSelectedKeys([])
  }, [activeTab, search, pageSize, selectedLocation])

  useEffect(() => {
    if (actionItem) {
      setTargetWarehouse(actionItem.warehouse_id)
      setTargetStatus(
        actionItem.sourceType === "repair"
          ? actionItem.status
          : actionItem.status === "received"
          ? "in_vault"
          : actionItem.status
      )
      setSelectedGoldBatch("new")
      setSelectedDiamondLot("new")
      if (actionType === "melt") {
        fetchActiveBatches(actionItem.warehouse_id)
      }
      if (actionType === "restock") {
        setNewBarcode("")
        generateUniqueBarcode(actionItem.item_category)
      }
    }
  }, [actionItem, actionType, generateUniqueBarcode])

  const fetchActiveBatches = async (warehouseId: string) => {
    if (!appUser?.company_id) return
    const [{ data: goldData }, { data: diaData }] = await Promise.all([
      supabase
        .from("inventory_gold_batches")
        .select("id, batch_number, remaining_weight_g, purity_karat")
        .eq("company_id", appUser.company_id)
        .eq("warehouse_id", warehouseId)
        .eq("status", "in_stock"),
      supabase
        .from("inventory_diamond_lots")
        .select("id, lot_number, remaining_weight_cts, remaining_pieces")
        .eq("company_id", appUser.company_id)
        .eq("warehouse_id", warehouseId)
        .eq("status", "in_stock"),
    ])

    if (goldData) setActiveGoldBatches(goldData)
    if (diaData) setActiveDiamondLots(diaData)
  }

  // --- SINGLE-ITEM ROUTING ACTION ---
  const executeAction = async () => {
    if (!actionItem || !actionType || !appUser) return

    if (actionType === "restock" && !newBarcode.trim()) {
      return toast.error("A new barcode is compulsory for restocking.")
    }
    if ((actionType === "repair" || actionType === "melt" || actionType === "status") && !actionNotes.trim()) {
      return toast.error("Please provide instructions or reasoning.")
    }

    setIsProcessing(true)
    try {
      // Direct Repair Ticket status update
      if (actionItem.sourceType === "repair") {
        const { error: repUpdErr } = await supabase
          .from("repair_tickets")
          .update({
            status: targetStatus,
            current_warehouse_id: targetWarehouse || actionItem.warehouse_id,
            defect_notes: actionItem.notes
              ? `${actionItem.notes}\n[${format(new Date(), "dd MMM")}]: ${actionNotes}`
              : actionNotes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", actionItem.sourceId)

        if (repUpdErr) throw repUpdErr

        toast.success(`Repair ticket updated to ${targetStatus.replace(/_/g, " ")}`)
        setActionItem(null)
        setActionType(null)
        setActionNotes("")
        fetchTriageData()
        return
      }

      let newStatus = "in_stock"
      let logMessage = ""
      const uniqueSuffix = Date.now().toString().slice(-5)
      let updatedWarehouseId = actionItem.warehouse_id

      if (actionType === "restock") {
        newStatus = "in_stock"
        logMessage = `QC Passed: Routed to Live Floor. Old Ref: ${actionItem.barcode}. Notes: ${actionNotes || "None"}`

        const { data: existing } = await supabase
          .from("inventory_items")
          .select("id")
          .eq("company_id", appUser.company_id)
          .eq("barcode", newBarcode.trim())
          .maybeSingle()
        if (existing) throw new Error(`Barcode ${newBarcode.trim()} is already assigned to another item.`)
      } else if (actionType === "repair") {
        newStatus = "pending_repair"
        updatedWarehouseId = targetWarehouse
        logMessage = `Routed to Repair at ${getWarehouseName(targetWarehouse)}. Defect: ${actionNotes}`

        const { error: repError } = await supabase.from("repair_tickets").insert([
          {
            company_id: appUser.company_id,
            ticket_number: `REP-${actionItem.barcode}-${uniqueSuffix}`,
            origin_warehouse_id: actionItem.warehouse_id,
            current_warehouse_id: targetWarehouse,
            item_description: actionItem.item_category || "Returned Item",
            gross_weight_g: actionItem.gross_weight_g || 0,
            purity: actionItem.purity_karat || "22K",
            diamond_weight_cts: actionItem.total_stone_weight_cts || 0,
            diamond_clarity: actionItem.diamond_clarity || null,
            diamond_color: actionItem.diamond_color || null,
            diamond_shape: actionItem.diamond_shape || null,
            defect_notes: actionNotes,
            status: "received_at_store",
          },
        ])
        if (repError) throw new Error("Failed to create repair ticket: " + repError.message)
      } else if (actionType === "status") {
        newStatus = targetStatus
        logMessage = `Status manually updated. Reason: ${actionNotes}`
      } else if (actionType === "melt") {
        newStatus = "melting"
        logMessage = `Routed to Melting/Refining. Reason: ${actionNotes}`

        const goldWeight = Number(actionItem.net_weight_g || actionItem.gross_weight_g || 0)
        const diamondCts = Number(actionItem.total_stone_weight_cts || 0)
        const diamondPcs = Number(actionItem.total_stone_pieces || 1)

        if (goldWeight > 0) {
          if (selectedGoldBatch === "new") {
            const { error: goldError } = await supabase.from("inventory_gold_batches").insert([
              {
                company_id: appUser.company_id,
                batch_number: `MLT-G-${actionItem.barcode}-${uniqueSuffix}`,
                purity_karat: actionItem.purity_karat || "22K",
                purity_percent: actionItem.purity_percent || 91.6,
                total_weight_g: goldWeight,
                remaining_weight_g: goldWeight,
                purchase_rate_per_g: 0,
                total_purchase_value: 0,
                warehouse_id: actionItem.warehouse_id,
                status: "in_stock",
              },
            ])
            if (goldError) throw new Error("Failed to generate scrap gold batch: " + goldError.message)
          } else {
            const { data: existingBatch } = await supabase
              .from("inventory_gold_batches")
              .select("remaining_weight_g, total_weight_g")
              .eq("id", selectedGoldBatch)
              .single()
            if (existingBatch) {
              await supabase
                .from("inventory_gold_batches")
                .update({
                  remaining_weight_g: Number(existingBatch.remaining_weight_g) + goldWeight,
                  total_weight_g: Number(existingBatch.total_weight_g) + goldWeight,
                })
                .eq("id", selectedGoldBatch)
            }
          }
        }

        if (diamondCts > 0) {
          if (selectedDiamondLot === "new") {
            const { error: diaError } = await supabase.from("inventory_diamond_lots").insert([
              {
                company_id: appUser.company_id,
                lot_number: `MLT-D-${actionItem.barcode}-${uniqueSuffix}`,
                lot_type: "packet",
                stone_type: "DIAMOND",
                total_pieces: diamondPcs,
                remaining_pieces: diamondPcs,
                total_weight_cts: diamondCts,
                remaining_weight_cts: diamondCts,
                purchase_currency: "INR",
                purchase_rate_per_ct: 0,
                total_purchase_value: 0,
                valuation_method: "manual",
                warehouse_id: actionItem.warehouse_id,
                status: "in_stock",
              },
            ])
            if (diaError) throw new Error("Failed to generate reclaimed diamond lot: " + diaError.message)
          } else {
            const { data: existingLot } = await supabase
              .from("inventory_diamond_lots")
              .select("remaining_weight_cts, total_weight_cts, remaining_pieces, total_pieces")
              .eq("id", selectedDiamondLot)
              .single()
            if (existingLot) {
              await supabase
                .from("inventory_diamond_lots")
                .update({
                  remaining_weight_cts: Number(existingLot.remaining_weight_cts) + diamondCts,
                  total_weight_cts: Number(existingLot.total_weight_cts) + diamondCts,
                  remaining_pieces: Number(existingLot.remaining_pieces) + diamondPcs,
                  total_pieces: Number(existingLot.total_pieces) + diamondPcs,
                })
                .eq("id", selectedDiamondLot)
            }
          }
        }
      }

      const newLogEntry = {
        timestamp: new Date().toISOString(),
        user_name: appUser.full_name || "System Auto",
        reason: logMessage,
        changes:
          actionType === "restock"
            ? `Barcode: ${actionItem.barcode} ➝ ${newBarcode.trim()} | Status: ${actionItem.status} ➝ ${newStatus}`
            : `Status: ${actionItem.status} ➝ ${newStatus}`,
      }

      if (actionItem.inventoryItemId) {
        const updatePayload: any = {
          status: newStatus,
          warehouse_id: updatedWarehouseId,
          barcode: actionType === "restock" ? newBarcode.trim() : actionItem.barcode,
          audit_history: [newLogEntry, ...(actionItem.audit_history || [])],
          last_status_change_at: new Date().toISOString(),
          updated_by: appUser.id || appUser.user_id,
        }
        if (actionType === "restock") updatePayload.is_exchanged = false

        const { error: invErr } = await supabase
          .from("inventory_items")
          .update(updatePayload)
          .eq("id", actionItem.inventoryItemId)
        if (invErr) throw invErr
      } else if (actionType === "restock") {
        const { data: insertedItem, error: insertErr } = await supabase
          .from("inventory_items")
          .insert([
            {
              company_id: appUser.company_id,
              warehouse_id: updatedWarehouseId,
              barcode: newBarcode.trim(),
              item_category: actionItem.item_category || "Old Gold",
              metal_type: actionItem.metal_type || "Gold",
              purity_karat: actionItem.purity_karat || "22K",
              purity_percent: actionItem.purity_percent || 91.6,
              gross_weight_g: actionItem.gross_weight_g || 0,
              net_weight_g: actionItem.net_weight_g || 0,
              total_stone_weight_cts: actionItem.total_stone_weight_cts || 0,
              diamond_shape: actionItem.diamond_shape || null,
              diamond_color: actionItem.diamond_color || null,
              diamond_clarity: actionItem.diamond_clarity || null,
              status: "in_stock",
              is_exchanged: false,
              audit_history: [newLogEntry],
            },
          ])
          .select("id")
          .single()
        if (insertErr) throw insertErr

        if (actionItem.sourceType === "exchange" && insertedItem?.id) {
          await supabase
            .from("exchange_ledger")
            .update({ inventory_item_id: insertedItem.id })
            .eq("id", actionItem.sourceId)
        }
      }

      if (actionItem.sourceType === "buyback") {
        await supabase
          .from("buybacks")
          .update({ status: newStatus })
          .eq("id", actionItem.sourceId)
      }

      toast.success(
        `Routing complete: ${INVENTORY_STATUSES.find((s) => s.value === newStatus)?.label || newStatus}`
      )
      setActionItem(null)
      setActionType(null)
      setActionNotes("")
      setNewBarcode("")
      fetchTriageData()
    } catch (err: any) {
      toast.error(err.message || "Failed to process item.")
    } finally {
      setIsProcessing(false)
    }
  }

  // --- BULK OPERATIONS ---
  const selectedRows = useMemo(
    () => allRows.filter((r) => selectedKeys.includes(r.rowKey)),
    [allRows, selectedKeys]
  )

  const handleBulkTransfer = () => {
    const linked = selectedRows.filter((r) => r.inventoryItemId)
    if (linked.length === 0) {
      return toast.error("Only system-linked inventory items can be transferred together.")
    }
    const whIds = new Set(linked.map((r) => r.warehouse_id).filter(Boolean))
    if (whIds.size > 1) {
      return toast.error("Selected items must belong to the same warehouse to transfer together.")
    }
    const ids = linked.map((r) => r.inventoryItemId).join(",")
    router.push(`/transfer/new?ids=${ids}&from=${Array.from(whIds)[0]}`)
  }

  const executeBulkStatusUpdate = async () => {
    if (selectedRows.length === 0 || !bulkReason.trim() || !appUser) {
      return toast.error("Please provide a reason for the bulk status update.")
    }
    setIsBulkProcessing(true)
    try {
      const invIds = Array.from(
        new Set(selectedRows.map((r) => r.inventoryItemId).filter(Boolean) as string[])
      )
      const bbIds = Array.from(
        new Set(selectedRows.filter((r) => r.sourceType === "buyback").map((r) => r.sourceId))
      )

      for (let i = 0; i < invIds.length; i += 100) {
        const chunk = invIds.slice(i, i + 100)
        const { error } = await supabase
          .from("inventory_items")
          .update({
            status: bulkTargetStatus,
            last_status_change_at: new Date().toISOString(),
            updated_by: appUser.id || appUser.user_id,
          })
          .in("id", chunk)
        if (error) throw error
      }

      for (let i = 0; i < bbIds.length; i += 100) {
        const chunk = bbIds.slice(i, i + 100)
        const { error } = await supabase
          .from("buybacks")
          .update({ status: bulkTargetStatus })
          .in("id", chunk)
        if (error) throw error
      }

      toast.success(`Updated ${selectedRows.length} items to ${bulkTargetStatus.replace(/_/g, " ")}.`)
      setIsBulkStatusOpen(false)
      setBulkReason("")
      setSelectedKeys([])
      fetchTriageData()
    } catch (err: any) {
      toast.error(err.message || "Bulk update failed.")
    } finally {
      setIsBulkProcessing(false)
    }
  }

  const allVisibleSelected =
    paginatedRows.length > 0 && paginatedRows.every((r) => selectedKeys.includes(r.rowKey))

  return (
    <div className="min-h-screen bg-[#fafafa] p-4 md:p-6 pb-24 font-sans">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/inventory">
              <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl bg-white">
                <ChevronLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <Undo2 className="w-5 h-5 text-rose-600" />
                Returns, Buybacks, Exchanges & Repairs Triage
              </h1>
              <p className="text-xs font-medium text-slate-500 mt-0.5">
                Unified triage desk for buybacks, exchanges, and repair tickets with full item & customer context.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-slate-200 shadow-sm shrink-0">
            <Store className="w-4 h-4 text-slate-400 ml-2" />
            <Select value={selectedLocation || ""} onValueChange={setSelectedLocation} disabled={isLocked}>
              <SelectTrigger className="h-8 border-none bg-transparent shadow-none text-xs font-bold text-slate-700 w-[200px] focus:ring-0">
                <SelectValue placeholder="Select Warehouse..." />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-slate-200 shadow-lg">
                {isHQ && (
                  <SelectItem value="ALL" className="text-xs font-bold text-indigo-600">
                    All Vaults (Global View)
                  </SelectItem>
                )}
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id} className="text-xs font-medium">
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TriageTab)}>
            <TabsList className="bg-slate-100 p-1 rounded-xl h-auto flex-wrap">
              <TabsTrigger value="all" className="text-xs font-bold rounded-lg px-3 py-1.5">
                All Triage <Badge className="ml-1.5 bg-white text-slate-700 shadow-none px-1.5">{counts.all}</Badge>
              </TabsTrigger>
              <TabsTrigger value="exchanges" className="text-xs font-bold rounded-lg px-3 py-1.5">
                Exchanges <Badge className="ml-1.5 bg-rose-50 text-rose-700 shadow-none px-1.5">{counts.exchanges}</Badge>
              </TabsTrigger>
              <TabsTrigger value="buybacks" className="text-xs font-bold rounded-lg px-3 py-1.5">
                Buybacks <Badge className="ml-1.5 bg-amber-50 text-amber-700 shadow-none px-1.5">{counts.buybacks}</Badge>
              </TabsTrigger>
              <TabsTrigger value="repairs" className="text-xs font-bold rounded-lg px-3 py-1.5">
                Repairs <Badge className="ml-1.5 bg-blue-50 text-blue-700 shadow-none px-1.5">{counts.repairs}</Badge>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search barcode, customer, invoice, notes..."
                className="pl-9 h-9 text-xs bg-slate-50 border-slate-200"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={fetchTriageData}>
              <RefreshCw className={`w-4 h-4 text-slate-500 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Triage Table */}
        <Card className="bg-white border-slate-200 shadow-sm overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow>
                  <TableHead className="w-[44px] px-4 h-11">
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={() =>
                        setSelectedKeys(allVisibleSelected ? [] : paginatedRows.map((r) => r.rowKey))
                      }
                    />
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11">
                    Linked Item & Origin
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11">
                    Customer & Ref
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11">
                    Notes / Defect Details
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11">
                    Status & Date
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11 text-right">
                    Value
                  </TableHead>
                  <TableHead className="text-[10px] font-bold uppercase tracking-widest text-slate-500 h-11 text-right">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                      <span className="text-xs font-medium">Loading buybacks, exchanges & repairs...</span>
                    </TableCell>
                  </TableRow>
                ) : paginatedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-48 text-center text-slate-400">
                      <ShieldAlert className="w-8 h-8 mx-auto mb-3 opacity-20" />
                      <span className="text-sm font-semibold tracking-tight block">No Records Found</span>
                      <p className="text-xs mt-1">No records match the current branch and filter.</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.map((item) => {
                    const isSelected = selectedKeys.includes(item.rowKey)
                    const diaSpecs = [item.diamond_shape, item.diamond_color, item.diamond_clarity]
                      .filter(Boolean)
                      .join(" / ")

                    return (
                      <TableRow
                        key={item.rowKey}
                        className={cn("hover:bg-slate-50 transition-colors", isSelected && "bg-indigo-50/40")}
                      >
                        <TableCell className="px-4 py-3">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() =>
                              setSelectedKeys((prev) =>
                                prev.includes(item.rowKey)
                                  ? prev.filter((k) => k !== item.rowKey)
                                  : [...prev, item.rowKey]
                              )
                            }
                          />
                        </TableCell>

                        <TableCell className="py-3">
                          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                            {item.sourceType === "repair" ? (
                              <Wrench className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            ) : (
                              <Package className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            )}
                            <span className="font-mono font-bold text-sm text-slate-900">
                              {item.barcode}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[9px] uppercase font-bold tracking-widest px-1.5 py-0 h-4",
                                item.sourceType === "exchange"
                                  ? "bg-rose-50 text-rose-600 border-rose-200"
                                  : item.sourceType === "buyback"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                              )}
                            >
                              {item.sourceType}
                            </Badge>

                            {item.sourceType !== "repair" && (
                              item.inventoryItemId ? (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0 h-4 bg-indigo-50 text-indigo-700 border-indigo-200"
                                >
                                  OLD SYSTEM ITEM
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0 h-4 bg-emerald-50 text-emerald-700 border-emerald-200"
                                >
                                  NEW / EXTERNAL
                                </Badge>
                              )
                            )}
                          </div>
                          <div className="text-xs text-slate-700 font-semibold">
                            {item.item_category} ({item.purity_karat})
                            {item.sku_reference && (
                              <span className="text-[10px] font-mono text-slate-400 ml-1.5">
                                SKU: {item.sku_reference}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Gross: {item.gross_weight_g.toFixed(3)}g
                            {item.net_weight_g > 0 && ` • Net: ${item.net_weight_g.toFixed(3)}g`}
                            {item.total_stone_weight_cts > 0 &&
                              ` • Dia: ${item.total_stone_weight_cts.toFixed(2)}ct`}
                            {diaSpecs && ` (${diaSpecs})`}
                          </div>
                        </TableCell>

                        <TableCell className="py-3">
                          <div className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            {item.customer_name || "Walk-in"}
                          </div>
                          {item.customer_phone && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {item.customer_phone}
                            </div>
                          )}
                          {item.reference_invoice_number && (
                            <div className="text-[10px] font-mono text-indigo-600 font-semibold mt-1">
                              Inv: {item.reference_invoice_number}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="py-3 max-w-[240px]">
                          <div className="bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs text-slate-700 whitespace-pre-wrap line-clamp-2">
                            {item.notes || <span className="text-slate-400 italic">No notes recorded</span>}
                          </div>
                        </TableCell>

                        <TableCell className="py-3">
                          <Badge
                            variant="outline"
                            className="text-[10px] font-bold uppercase tracking-wider bg-slate-50 text-slate-700 border-slate-200"
                          >
                            {item.status.replace(/_/g, " ")}
                          </Badge>
                          <div className="text-[10px] text-slate-500 font-medium mt-1 flex items-center gap-1">
                            <Store className="w-3 h-3" />
                            {getWarehouseName(item.warehouse_id)}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {format(new Date(item.created_at), "dd MMM yy, HH:mm")}
                          </div>
                        </TableCell>

                        <TableCell className="py-3 text-right font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
                          ₹{item.value.toLocaleString("en-IN")}
                        </TableCell>

                        <TableCell className="py-3 text-right">
                          <div className="flex justify-end gap-1.5 flex-wrap">
                            <Button
                              size="icon"
                              variant="outline"
                              className="h-7 w-7 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                              title="View Full Schema Details"
                              onClick={() => setDetailRow(item)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>

                            {item.sourceType === "repair" ? (
                              <Button
                                size="sm"
                                className="h-7 px-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold"
                                onClick={() => {
                                  setActionItem(item)
                                  setActionType("status")
                                }}
                              >
                                <Activity className="w-3 h-3 mr-1" /> Update Repair
                              </Button>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold"
                                  onClick={() => {
                                    setActionItem(item)
                                    setActionType("restock")
                                  }}
                                >
                                  <CheckCircle2 className="w-3 h-3 mr-1" /> Live Floor
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 text-[11px] font-bold"
                                  onClick={() => {
                                    setActionItem(item)
                                    setActionType("repair")
                                  }}
                                >
                                  <Wrench className="w-3 h-3 mr-1" /> Repair
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-[11px] font-bold"
                                  onClick={() => {
                                    setActionItem(item)
                                    setActionType("melt")
                                  }}
                                >
                                  <Flame className="w-3 h-3 mr-1" /> Melt
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-7 px-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold"
                                  onClick={() => {
                                    setActionItem(item)
                                    setActionType("status")
                                  }}
                                >
                                  <Activity className="w-3 h-3 mr-1" /> Status
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Footer */}
          <div className="bg-slate-50 border-t border-slate-200 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Rows per page:</span>
              <Select value={pageSize.toString()} onValueChange={(v) => setPageSize(Number(v))}>
                <SelectTrigger className="h-8 w-[76px] text-xs bg-white font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="200">200</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-xs text-slate-500 font-medium">
                Showing{" "}
                <strong className="text-slate-700">
                  {tabRows.length > 0 ? page * pageSize + 1 : 0}
                </strong>{" "}
                to{" "}
                <strong className="text-slate-700">
                  {Math.min((page + 1) * pageSize, tabRows.length)}
                </strong>{" "}
                of <strong className="text-slate-700">{tabRows.length}</strong> records
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 text-xs bg-white"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="w-4 h-4 mr-1" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 text-xs bg-white"
                  disabled={(page + 1) * pageSize >= tabRows.length}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* FLOATING BULK ACTION BAR */}
        {selectedKeys.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white p-1.5 rounded-2xl shadow-2xl flex items-center gap-2 border border-slate-700/60 animate-in slide-in-from-bottom-6">
            <div className="flex items-center gap-2 pl-3 pr-3 border-r border-slate-700">
              <div className="h-7 w-7 bg-indigo-500 rounded-lg flex items-center justify-center text-xs font-bold">
                {selectedKeys.length}
              </div>
              <span className="text-xs font-medium text-slate-300">Selected</span>
            </div>

            <Button
              size="sm"
              onClick={() => setIsBulkStatusOpen(true)}
              className="h-8 px-3.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-xl"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" /> Bulk Status
            </Button>

            <Button
              size="sm"
              onClick={handleBulkTransfer}
              className="h-8 px-3.5 text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 rounded-xl"
            >
              <Truck className="w-3.5 h-3.5 mr-1.5" /> Bulk Transfer
            </Button>

            <Button
              size="icon"
              variant="ghost"
              onClick={() => setSelectedKeys([])}
              className="h-8 w-8 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* FULL DETAILS MODAL */}
        <Dialog open={!!detailRow} onOpenChange={(open) => !open && setDetailRow(null)}>
          <DialogContent className="sm:max-w-[560px] max-h-[85vh] overflow-y-auto">
            {detailRow && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base font-bold">
                    <FileText className="w-4 h-4 text-indigo-600" />
                    {detailRow.barcode} — Full Record Details
                  </DialogTitle>
                  <DialogDescription asChild>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {detailRow.sourceType}
                      </Badge>
                      {detailRow.sourceType !== "repair" && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "uppercase text-[10px]",
                            detailRow.inventoryItemId
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          )}
                        >
                          {detailRow.inventoryItemId ? "Old System Item" : "New / External Item"}
                        </Badge>
                      )}
                      <span>Status: {detailRow.status.replace(/_/g, " ")}</span>
                    </div>
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2 text-xs">
                  {/* Dates & Branch */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Created At</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {format(new Date(detailRow.created_at), "dd MMM yyyy, hh:mm a")}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Current Branch</span>
                      <span className="font-semibold text-slate-800">
                        {getWarehouseName(detailRow.warehouse_id)}
                      </span>
                    </div>
                    {detailRow.origin_warehouse_id && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Origin Branch</span>
                        <span className="font-semibold text-slate-800">
                          {getWarehouseName(detailRow.origin_warehouse_id)}
                        </span>
                      </div>
                    )}
                    {detailRow.expected_delivery_date && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Expected Delivery</span>
                        <span className="font-mono font-semibold text-indigo-700 flex items-center gap-1">
                          <CalendarDays className="w-3 h-3" />
                          {format(new Date(detailRow.expected_delivery_date), "dd MMM yyyy")}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Customer & Linked Invoice */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-white border border-slate-200">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
                      <span className="font-semibold text-slate-900">
                        {detailRow.customer_name || "Walk-in / Unlinked"}
                      </span>
                      {detailRow.customer_phone && (
                        <span className="block font-mono text-[11px] text-slate-500">
                          {detailRow.customer_phone}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Linked Invoice / SKU</span>
                      <span className="font-mono font-semibold text-indigo-700 block">
                        {detailRow.reference_invoice_number || "N/A"}
                      </span>
                      {detailRow.sku_reference && (
                        <span className="font-mono text-[11px] text-slate-500">
                          SKU: {detailRow.sku_reference}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Physical & Diamond Specs */}
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Gem className="w-3 h-3 text-blue-500" /> Linked Item & Physical Specs
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Category</span>
                        <span className="font-semibold text-slate-800">{detailRow.item_category}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Metal / Purity</span>
                        <span className="font-semibold text-slate-800">
                          {detailRow.metal_type} ({detailRow.purity_karat})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Gross / Net Wt</span>
                        <span className="font-mono font-semibold text-slate-800">
                          {detailRow.gross_weight_g.toFixed(3)}g / {detailRow.net_weight_g.toFixed(3)}g
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Diamond Wt</span>
                        <span className="font-mono font-semibold text-blue-700">
                          {detailRow.total_stone_weight_cts.toFixed(2)} cts
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-slate-400 block">Clarity / Color / Shape</span>
                        <span className="font-semibold text-slate-800">
                          {[detailRow.diamond_clarity, detailRow.diamond_color, detailRow.diamond_shape]
                            .filter(Boolean)
                            .join(" / ") || "---"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Financials */}
                  <div className="p-3 rounded-xl bg-emerald-50/40 border border-emerald-100 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {detailRow.sourceType === "buyback" && (
                      <>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Gross Value</span>
                          <span className="font-mono font-bold">₹{(detailRow.gross_value || 0).toLocaleString("en-IN")}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-rose-500 block">Deductions ({detailRow.buyback_percent}%)</span>
                          <span className="font-mono font-bold text-rose-600">-₹{(detailRow.deduction_amount || 0).toLocaleString("en-IN")}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-emerald-700 block">Net Refund</span>
                          <span className="font-mono font-black text-emerald-700">₹{(detailRow.net_refund || 0).toLocaleString("en-IN")}</span>
                        </div>
                      </>
                    )}
                    {detailRow.sourceType === "exchange" && (
                      <div>
                        <span className="text-[10px] text-emerald-700 block">Exchange Credit</span>
                        <span className="font-mono font-black text-emerald-700">₹{detailRow.value.toLocaleString("en-IN")}</span>
                      </div>
                    )}
                    {detailRow.sourceType === "repair" && (
                      <>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Est. / Actual Cost</span>
                          <span className="font-mono font-bold">
                            ₹{(detailRow.estimated_cost || 0).toLocaleString("en-IN")} / ₹{(detailRow.actual_cost || 0).toLocaleString("en-IN")}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-emerald-700 block">Advance Paid</span>
                          <span className="font-mono font-bold text-emerald-700">₹{(detailRow.advance_paid || 0).toLocaleString("en-IN")}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Labor Charges</span>
                          <span className="font-mono font-bold">₹{(detailRow.labor_charges || 0).toLocaleString("en-IN")}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Full Notes / Defect Instructions */}
                  <div className="p-3 rounded-xl bg-amber-50/40 border border-amber-200/70">
                    <span className="text-[10px] font-bold uppercase text-amber-800 block mb-1">
                      {detailRow.sourceType === "repair" ? "Defect Notes & Instructions" : "Intake Notes"}
                    </span>
                    <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {detailRow.notes || "No notes recorded."}
                    </p>
                  </div>

                  {/* Condition Photo (Repairs) */}
                  {detailRow.condition_photo_url && (
                    <div className="rounded-xl overflow-hidden border border-slate-200">
                      <img
                        src={detailRow.condition_photo_url}
                        alt="Condition"
                        className="w-full max-h-48 object-cover"
                      />
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setDetailRow(null)}>
                    Close
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* BULK STATUS MODAL */}
        <Dialog open={isBulkStatusOpen} onOpenChange={setIsBulkStatusOpen}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">
                Bulk Status Update ({selectedKeys.length} items)
              </DialogTitle>
              <DialogDescription className="text-xs">
                Update the status for all selected buyback/exchange items at once.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Target Status</Label>
                <Select value={bulkTargetStatus} onValueChange={setBulkTargetStatus}>
                  <SelectTrigger className="h-10 text-xs bg-slate-50">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVENTORY_STATUSES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Reason *</Label>
                <Input
                  placeholder="e.g. Batch routed to HO for refining"
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsBulkStatusOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={executeBulkStatusUpdate}
                disabled={isBulkProcessing || !bulkReason.trim()}
                className="bg-slate-900 text-white"
              >
                {isBulkProcessing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Update {selectedKeys.length} Items
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* SINGLE-ITEM DECISION MODAL */}
        <Dialog open={!!actionItem} onOpenChange={(val) => !val && setActionItem(null)}>
          <DialogContent className="sm:max-w-[480px]">
            <DialogHeader>
              <DialogTitle
                className={`flex items-center gap-2 ${
                  actionType === "restock"
                    ? "text-emerald-600"
                    : actionType === "repair"
                    ? "text-amber-600"
                    : actionType === "melt"
                    ? "text-red-600"
                    : "text-slate-800"
                }`}
              >
                {actionType === "restock" && <CheckCircle2 className="w-5 h-5" />}
                {actionType === "repair" && <Wrench className="w-5 h-5" />}
                {actionType === "melt" && <Flame className="w-5 h-5" />}
                {actionType === "status" && <Activity className="w-5 h-5" />}

                {actionItem?.sourceType === "repair"
                  ? "Update Repair Ticket"
                  : actionType === "restock"
                  ? "Push to Live Floor"
                  : actionType === "repair"
                  ? "Send to Repair"
                  : actionType === "melt"
                  ? "Send to Melting"
                  : "Update Item Status"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Routing <strong className="text-slate-800">{actionItem?.barcode}</strong>.
              </DialogDescription>
            </DialogHeader>

            <div className="py-2 space-y-4">
              {actionType === "restock" && (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900">
                    <strong>
                      {actionItem?.inventoryItemId ? "Old System Item:" : "New / External Item:"}
                    </strong>{" "}
                    {actionItem?.inventoryItemId
                      ? `Updates existing inventory record (${actionItem.barcode}) and moves it to Live Stock.`
                      : `Creates a brand-new Live Stock inventory item from this external ${actionItem?.sourceType}.`}
                  </div>

                  <Label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    Auto-Generated New Barcode
                    <span className="text-emerald-600 text-[10px] uppercase">Verified Unique</span>
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Generating unique barcode..."
                      className="font-mono text-sm uppercase bg-slate-50 flex-1"
                      value={newBarcode}
                      onChange={(e) => setNewBarcode(e.target.value.toUpperCase())}
                      disabled={isGeneratingBarcode}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => generateUniqueBarcode(actionItem?.item_category)}
                      disabled={isGeneratingBarcode}
                      className="h-10 px-3 text-xs font-semibold shrink-0"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 mr-1.5 ${isGeneratingBarcode ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </Button>
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono">
                    Audit Trail: {actionItem?.barcode} ➝ {newBarcode || "..."}
                  </p>
                </div>
              )}

              {(actionType === "repair" || actionItem?.sourceType === "repair") && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">
                    Current / Destination Workshop
                  </Label>
                  <Select value={targetWarehouse} onValueChange={setTargetWarehouse}>
                    <SelectTrigger className="h-10 text-xs bg-slate-50 border-slate-300">
                      <SelectValue placeholder="Select location..." />
                    </SelectTrigger>
                    <SelectContent>
                      {warehouses.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          {w.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {actionType === "status" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">New Status</Label>
                  <Select value={targetStatus} onValueChange={setTargetStatus}>
                    <SelectTrigger className="h-10 text-xs bg-slate-50 border-slate-300">
                      <SelectValue placeholder="Select status..." />
                    </SelectTrigger>
                    <SelectContent>
                      {(actionItem?.sourceType === "repair"
                        ? REPAIR_STATUSES
                        : INVENTORY_STATUSES
                      ).map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {actionType === "melt" && (
                <div className="grid grid-cols-1 gap-4 p-3 bg-red-50/50 border border-red-100 rounded-lg">
                  {Number(actionItem?.gross_weight_g || actionItem?.net_weight_g) > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-700">Target Gold Batch</Label>
                      <Select value={selectedGoldBatch} onValueChange={setSelectedGoldBatch}>
                        <SelectTrigger className="h-10 text-xs bg-white border-slate-300">
                          <SelectValue placeholder="Select..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new" className="text-emerald-600 font-bold">
                            Create New Scrap Batch
                          </SelectItem>
                          {activeGoldBatches.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.batch_number} ({b.remaining_weight_g}g - {b.purity_karat})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {Number(actionItem?.total_stone_weight_cts) > 0 && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-slate-700">Target Diamond Lot</Label>
                      <Select value={selectedDiamondLot} onValueChange={setSelectedDiamondLot}>
                        <SelectTrigger className="h-10 text-xs bg-white border-slate-300">
                          <SelectValue placeholder="Select..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new" className="text-emerald-600 font-bold">
                            Create New Diamond Lot
                          </SelectItem>
                          {activeDiamondLots.map((l) => (
                            <SelectItem key={l.id} value={l.id}>
                              {l.lot_number} ({l.remaining_weight_cts}ct)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  {actionType === "restock" ? "QC Notes" : "Routing Instructions / Reason"}
                  {actionType !== "restock" && (
                    <span className="text-rose-500 text-[10px] uppercase">Required</span>
                  )}
                </Label>
                <Textarea
                  className="resize-none text-xs bg-slate-50"
                  rows={3}
                  placeholder="Enter details or instructions..."
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setActionItem(null)} className="h-9 text-xs font-bold">
                Cancel
              </Button>
              <Button
                onClick={executeAction}
                disabled={
                  isProcessing ||
                  (actionType === "restock" && (!newBarcode.trim() || isGeneratingBarcode)) ||
                  ((actionType === "repair" || actionType === "melt" || actionType === "status") &&
                    !actionNotes.trim())
                }
                className={`h-9 text-xs font-bold text-white ${
                  actionType === "restock"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : actionType === "repair"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : actionType === "melt"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-slate-800 hover:bg-slate-900"
                }`}
              >
                {isProcessing && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Confirm Update
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}