"use client"

import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { format } from 'date-fns'
import {
  Download, Loader2, Search, RefreshCw,
  TrendingUp, Calendar, Store, CreditCard, Receipt,
  Sparkles, Trophy, User, Target, BarChart3,
  ChevronLeft, ChevronRight
} from 'lucide-react'

import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabaseClient'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue
} from '@/components/ui/select'
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow
} from '@/components/ui/table'

export function SalesVelocityReport() {
  const { appUser } = useAuth()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [metricsLoading, setMetricsLoading] = useState(true)
  const [exporting, setExporting] = useState(false)

  // Paginated table rows + lightweight summary rows for KPIs/Analytics
  const [data, setData] = useState<any[]>([])
  const [summaryRows, setSummaryRows] = useState<any[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [warehouses, setWarehouses] = useState<any[]>([])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)

  const [showAnalytics, setShowAnalytics] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [filterWarehouse, setFilterWarehouse] = useState('all')
  const [filterPayment, setFilterPayment] = useState('all')

  const [startDate, setStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 30)
    return d.toISOString().split('T')[0]
  })
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0])

  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    invoiceCount: 0,
    avgOrderValue: 0,
    topPaymentMode: '--'
  })

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  // Helper to get exclusive upper-bound date string
  const getSafeEndDateStr = useCallback(() => {
    const safeEndDate = new Date(endDate)
    safeEndDate.setDate(safeEndDate.getDate() + 1)
    return safeEndDate.toISOString().split('T')[0]
  }, [endDate])

  // Fetch Warehouses
  useEffect(() => {
    async function fetchWarehouses() {
      if (!appUser?.company_id) return
      const { data } = await supabase
        .from('warehouses')
        .select('id, name')
        .eq('company_id', appUser.company_id)
      if (data) setWarehouses(data)
    }
    fetchWarehouses()
  }, [appUser])

  // Reset to page 1 whenever filters or pageSize change
  useEffect(() => {
    setCurrentPage(1)
  }, [filterWarehouse, filterPayment, startDate, endDate, search, pageSize])

  // 1. FAST PAGINATED TABLE FETCH (only loads current page rows)
  const fetchTablePage = useCallback(async () => {
    if (!appUser?.company_id) return
    setLoading(true)

    try {
      const safeEndDateStr = getSafeEndDateStr()
      const from = (currentPage - 1) * pageSize
      const to = from + pageSize - 1

      let q = supabase
        .from('invoices')
        .select(
          `
          id, invoice_number, created_at, final_total, payment_mode, warehouse_id, user_id, status,
          customers(full_name, phone),
          profiles(full_name, role)
        `,
          { count: 'exact' }
        )
        .eq('company_id', appUser.company_id)
        .gte('created_at', startDate)
        .lt('created_at', safeEndDateStr)
        .order('created_at', { ascending: false })
        .range(from, to)

      if (filterWarehouse !== 'all') q = q.eq('warehouse_id', filterWarehouse)
      if (filterPayment !== 'all') q = q.ilike('payment_mode', `%${filterPayment}%`)
      if (search.trim()) q = q.ilike('invoice_number', `%${search.trim()}%`)

      const { data: pageRows, count, error } = await q
      if (error) throw error

      setData(pageRows || [])
      setTotalCount(count || 0)
    } catch (err: any) {
      toast({ title: "Fetch Failed", description: err.message, variant: "destructive" })
      console.error("Sales Table Fetch Error:", err)
    } finally {
      setLoading(false)
    }
  }, [appUser, currentPage, pageSize, filterWarehouse, filterPayment, startDate, search, getSafeEndDateStr, toast])

  // 2. LIGHTWEIGHT SUMMARY FETCH (for accurate KPIs & Matrix Analytics across all matching rows)
  const fetchSummaryMetrics = useCallback(async () => {
    if (!appUser?.company_id) return
    setMetricsLoading(true)

    try {
      const safeEndDateStr = getSafeEndDateStr()
      const CHUNK_SIZE = 1000
      let allSummary: any[] = []
      let from = 0
      let hasMore = true

      while (hasMore) {
        let q = supabase
          .from('invoices')
          .select('final_total, payment_mode, status, warehouse_id, user_id, profiles(full_name)')
          .eq('company_id', appUser.company_id)
          .gte('created_at', startDate)
          .lt('created_at', safeEndDateStr)
          .order('created_at', { ascending: false })
          .range(from, from + CHUNK_SIZE - 1)

        if (filterWarehouse !== 'all') q = q.eq('warehouse_id', filterWarehouse)
        if (filterPayment !== 'all') q = q.ilike('payment_mode', `%${filterPayment}%`)
        if (search.trim()) q = q.ilike('invoice_number', `%${search.trim()}%`)

        const { data: chunk, error } = await q
        if (error) throw error

        if (chunk && chunk.length > 0) {
          allSummary = allSummary.concat(chunk)
        }

        if (!chunk || chunk.length < CHUNK_SIZE) {
          hasMore = false
        } else {
          from += CHUNK_SIZE
        }
      }

      setSummaryRows(allSummary)

      let totalRev = 0
      let validInvoiceCount = 0
      const paymentCounts: Record<string, number> = {}

      allSummary.forEach((inv) => {
        if (inv.status === 'CANCELLED') return

        totalRev += Number(inv.final_total) || 0
        validInvoiceCount += 1
        const mode = (inv.payment_mode || 'Unknown').toUpperCase()
        paymentCounts[mode] = (paymentCounts[mode] || 0) + 1
      })

      let topMode = '--'
      let maxCount = 0
      for (const [mode, count] of Object.entries(paymentCounts)) {
        if (count > maxCount) {
          maxCount = count
          topMode = mode
        }
      }

      setMetrics({
        totalRevenue: totalRev,
        invoiceCount: validInvoiceCount,
        avgOrderValue: validInvoiceCount ? totalRev / validInvoiceCount : 0,
        topPaymentMode: topMode
      })
    } catch (err: any) {
      console.error("Sales Metrics Fetch Error:", err)
    } finally {
      setMetricsLoading(false)
    }
  }, [appUser, filterWarehouse, filterPayment, startDate, search, getSafeEndDateStr])

  // Trigger table fetch on page or filter change
  useEffect(() => {
    const delay = setTimeout(() => {
      fetchTablePage()
    }, 200)
    return () => clearTimeout(delay)
  }, [fetchTablePage])

  // Trigger summary metrics fetch only when filters change (not on page flip)
  useEffect(() => {
    const delay = setTimeout(() => {
      fetchSummaryMetrics()
    }, 300)
    return () => clearTimeout(delay)
  }, [fetchSummaryMetrics])

  const handleRefresh = () => {
    fetchTablePage()
    fetchSummaryMetrics()
  }

  // --- AI HELPER: SALES MATRIX ANALYTICS ---
  const analytics = useMemo(() => {
    if (!showAnalytics || summaryRows.length === 0) return null

    const branchStats: Record<string, { name: string; revenue: number; count: number }> = {}
    const staffStats: Record<string, { name: string; revenue: number; count: number }> = {}

    summaryRows.forEach((inv) => {
      if (inv.status === 'CANCELLED') return

      const wName = warehouses.find((w) => w.id === inv.warehouse_id)?.name || 'Unknown Branch'
      const staffName =
        inv.profiles?.full_name ||
        (inv.user_id ? `Staff (${inv.user_id.substring(0, 5).toUpperCase()})` : 'System / Admin')
      const rev = Number(inv.final_total) || 0

      if (!branchStats[wName]) branchStats[wName] = { name: wName, revenue: 0, count: 0 }
      branchStats[wName].revenue += rev
      branchStats[wName].count += 1

      if (!staffStats[staffName]) staffStats[staffName] = { name: staffName, revenue: 0, count: 0 }
      staffStats[staffName].revenue += rev
      staffStats[staffName].count += 1
    })

    const branchLeaderboard = Object.values(branchStats).sort((a, b) => b.revenue - a.revenue)
    const staffLeaderboard = Object.values(staffStats).sort((a, b) => b.revenue - a.revenue)

    const maxBranchRev = branchLeaderboard[0]?.revenue || 1
    const maxStaffRev = staffLeaderboard[0]?.revenue || 1

    const topAovBranch = [...branchLeaderboard].sort(
      (a, b) => b.revenue / b.count - a.revenue / a.count
    )[0]

    return {
      topBranch: branchLeaderboard[0],
      topStaff: staffLeaderboard[0],
      topAovBranch,
      branchLeaderboard,
      staffLeaderboard,
      maxBranchRev,
      maxStaffRev
    }
  }, [summaryRows, showAnalytics, warehouses])

  const formatActivityTimeline = (timeline: any): string => {
    if (!timeline) return ''
    let list = timeline
    if (typeof timeline === 'string') {
      try {
        list = JSON.parse(timeline)
      } catch {
        return timeline
      }
    }
    if (!Array.isArray(list) || list.length === 0) return ''

    return list
      .map((entry: any) => {
        if (typeof entry === 'string') return entry
        if (entry && typeof entry === 'object') {
          const dateVal = entry.date || entry.timestamp || entry.created_at || entry.at || ''
          const dateStr = dateVal ? String(dateVal).slice(0, 10) : ''
          const typeStr = entry.type || entry.action || entry.event || entry.title || ''
          const noteStr = entry.note || entry.notes || entry.description || entry.message || entry.details || ''
          const parts = [dateStr, typeStr, noteStr].filter(Boolean)
          return parts.length > 0 ? parts.join(' - ') : JSON.stringify(entry)
        }
        return String(entry)
      })
      .join(' | ')
  }

  const downloadBlob = (headers: string[], rows: any[][], filename: string) => {
    const csvContent =
      '\uFEFF' +
      [
        headers.join(','),
        ...rows.map((row) =>
          row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
        )
      ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // 3. ON-DEMAND FULL CSV EXPORT (fetches all matching rows with full GST, voucher & item details)
  const handleExport = async () => {
    if (!appUser?.company_id || totalCount === 0) {
      return toast({ title: "Empty Data", description: "No records to export.", variant: "destructive" })
    }
    setExporting(true)

    try {
      const safeEndDateStr = getSafeEndDateStr()
      const CHUNK_SIZE = 1000
      let exportRows: any[] = []
      let from = 0
      let hasMore = true

      while (hasMore) {
        let q = supabase
          .from('invoices')
          .select(`
            *,
            customers(
              full_name, phone, email, birth_date, anniversary_date,
              city, address, pan_no, gstin, activity_timeline
            ),
            profiles(full_name, role),
            invoice_items(
              inventory_items(item_category, purity_karat, barcode, gross_weight_g, net_weight_g, total_stone_weight_cts, huid_code)
            )
          `)
          .eq('company_id', appUser.company_id)
          .gte('created_at', startDate)
          .lt('created_at', safeEndDateStr)
          .order('created_at', { ascending: false })
          .range(from, from + CHUNK_SIZE - 1)

        if (filterWarehouse !== 'all') q = q.eq('warehouse_id', filterWarehouse)
        if (filterPayment !== 'all') q = q.ilike('payment_mode', `%${filterPayment}%`)
        if (search.trim()) q = q.ilike('invoice_number', `%${search.trim()}%`)

        const { data: chunk, error } = await q
        if (error) throw error

        if (chunk && chunk.length > 0) {
          exportRows = exportRows.concat(chunk)
        }

        if (!chunk || chunk.length < CHUNK_SIZE) {
          hasMore = false
        } else {
          from += CHUNK_SIZE
        }
      }

      const headers = [
        "Date", "Invoice Number", "Status", "Branch",
        "Customer Name", "Customer Phone", "Email", "DOB", "Anniversary Date",
        "City", "Address", "PAN No", "GSTIN", "Activity Timeline",
        "Item Barcodes", "Item Categories", "Total Gross Wt (g)", "Total Net Wt (g)", "Total Stone Wt (cts)", "HUIDs",
        "Billed By (Name)", "Billed By (Role)",
        "Subtotal", "Voucher Code", "Voucher Discount", "Manual Discount",
        "CGST", "SGST", "GST Total",
        "Final Total", "Payment Mode", "Cancellation Reason"
      ]

      const csvRows = exportRows.map((inv) => {
        const cust = Array.isArray(inv.customers) ? inv.customers[0] : inv.customers
        const barcodes = inv.invoice_items?.map((i: any) => i.inventory_items?.barcode).filter(Boolean).join(', ') || ''
        const categories = inv.invoice_items?.map((i: any) => i.inventory_items?.item_category).filter(Boolean).join(', ') || ''
        const totalGross = inv.invoice_items?.reduce((sum: number, i: any) => sum + (Number(i.inventory_items?.gross_weight_g) || 0), 0) || 0
        const totalNet = inv.invoice_items?.reduce((sum: number, i: any) => sum + (Number(i.inventory_items?.net_weight_g) || 0), 0) || 0
        const totalStone = inv.invoice_items?.reduce((sum: number, i: any) => sum + (Number(i.inventory_items?.total_stone_weight_cts) || 0), 0) || 0
        const huids = inv.invoice_items?.map((i: any) => i.inventory_items?.huid_code).filter(Boolean).join(', ') || ''

        const rawTaxTotal = Number(inv.gst_amount ?? inv.tax_amount ?? inv.total_gst ?? 0)
        const cgst = Number(inv.cgst_amount ?? inv.cgst ?? (rawTaxTotal ? rawTaxTotal / 2 : 0))
        const sgst = Number(inv.sgst_amount ?? inv.sgst ?? (rawTaxTotal ? rawTaxTotal / 2 : 0))
        const igst = Number(inv.igst_amount ?? inv.igst ?? 0)
        const gstTotal = rawTaxTotal || cgst + sgst + igst

        const voucherCode = inv.voucher_code ?? inv.coupon_code ?? ''
        const voucherDiscount = Number(inv.voucher_discount ?? inv.voucher_discount_amount ?? inv.coupon_discount ?? 0)
        const manualDiscount = Number(inv.manual_discount ?? inv.discount_amount ?? 0)

        return [
          format(new Date(inv.created_at), 'yyyy-MM-dd HH:mm:ss'),
          inv.invoice_number,
          inv.status || 'VALID',
          warehouses.find((w) => w.id === inv.warehouse_id)?.name || 'Unknown',
          cust?.full_name || 'Walk-in',
          cust?.phone || '',
          cust?.email || '',
          cust?.birth_date || '',
          cust?.anniversary_date || '',
          cust?.city || '',
          cust?.address || '',
          cust?.pan_no || '',
          cust?.gstin || '',
          formatActivityTimeline(cust?.activity_timeline),
          barcodes,
          categories,
          totalGross.toFixed(3),
          totalNet.toFixed(3),
          totalStone.toFixed(2),
          huids,
          inv.profiles?.full_name || 'System',
          inv.profiles?.role || 'N/A',
          Number(inv.subtotal || 0).toFixed(2),
          voucherCode,
          voucherDiscount.toFixed(2),
          manualDiscount.toFixed(2),
          cgst.toFixed(2),
          sgst.toFixed(2),
          gstTotal.toFixed(2),
          Number(inv.final_total || 0).toFixed(2),
          inv.payment_mode || '',
          inv.cancellation_reason || ''
        ]
      })

      downloadBlob(headers, csvRows, `Sales_Velocity_Report_${startDate}_to_${endDate}.csv`)
      toast({ title: "Export Complete", description: `${exportRows.length} invoices downloaded securely.` })
    } catch (err: any) {
      toast({ title: "Export Failed", description: err.message, variant: "destructive" })
      console.error("CSV Export Error:", err)
    } finally {
      setExporting(false)
    }
  }

  const showingFrom = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const showingTo = Math.min(currentPage * pageSize, totalCount)

  return (
    <div className="space-y-4 animate-in fade-in duration-500">
      {/* NATIVE APP STYLE FILTERS */}
      <div className="flex flex-col gap-2 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
        {/* Top Row: Search & Location */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search invoice..."
              className="pl-8 h-9 text-xs bg-gray-50 border-gray-200 rounded-lg focus-visible:ring-gray-300"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Button
            variant={showAnalytics ? "default" : "outline"}
            className={`h-9 px-4 text-xs font-bold rounded-lg hidden sm:flex transition-all ${
              showAnalytics
                ? 'bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600 shadow-md shadow-indigo-200'
                : 'border-indigo-200 text-indigo-600 bg-indigo-50/50 hover:bg-indigo-100'
            }`}
            onClick={() => setShowAnalytics(!showAnalytics)}
          >
            <Sparkles className={`h-3.5 w-3.5 mr-1.5 ${showAnalytics ? 'text-white' : 'text-indigo-500'}`} />
            Matrix Analytics
            <span
              className={`ml-2 px-1.5 py-0.5 rounded text-[8px] uppercase tracking-widest font-black transition-colors ${
                showAnalytics
                  ? 'bg-white/20 text-white'
                  : 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-sm'
              }`}
            >
              BETA
            </span>
          </Button>

          <Select value={filterWarehouse} onValueChange={setFilterWarehouse}>
            <SelectTrigger className="w-[110px] sm:w-[140px] h-9 text-xs font-bold bg-gray-50 border-gray-200 rounded-lg shrink-0">
              <Store className="w-3.5 h-3.5 mr-1.5 text-gray-500 hidden sm:block" />
              <SelectValue placeholder="Location" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Locations</SelectItem>
              {warehouses.map((w) => (
                <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Bottom Row: Dates, Payment & Actions */}
        <div className="flex items-center gap-2">
          {/* Clean Date Range Selector */}
          <div className="flex items-center bg-gray-50 border border-gray-200 rounded-lg h-9 px-1.5 gap-1 focus-within:ring-1 focus-within:ring-gray-300 sm:w-fit flex-1 sm:flex-initial min-w-0">
            <label className="flex items-center gap-1.5 px-1.5 rounded-md hover:bg-gray-100/80 transition-colors cursor-pointer min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 hidden sm:inline">
                From
              </span>
              <input
                type="date"
                aria-label="Start date"
                className="bg-transparent text-[11px] font-mono font-bold text-gray-800 outline-none cursor-pointer w-[112px] sm:w-[116px]"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>

            <span className="text-gray-300 text-xs font-bold select-none">→</span>

            <label className="flex items-center gap-1.5 px-1.5 rounded-md hover:bg-gray-100/80 transition-colors cursor-pointer min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 hidden sm:inline">
                To
              </span>
              <input
                type="date"
                aria-label="End date"
                className="bg-transparent text-[11px] font-mono font-bold text-gray-800 outline-none cursor-pointer w-[112px] sm:w-[116px]"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
          </div>

          <Select value={filterPayment} onValueChange={setFilterPayment}>
            <SelectTrigger className="w-[90px] sm:w-[130px] h-9 text-xs font-bold bg-gray-50 border-gray-200 rounded-lg shrink-0">
              <SelectValue placeholder="Mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Modes</SelectItem>
              <SelectItem value="cash">Cash</SelectItem>
              <SelectItem value="card">Card</SelectItem>
              <SelectItem value="upi">UPI / Bank</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" size="icon" className="h-9 w-9 rounded-lg border-gray-200 shrink-0" onClick={handleRefresh}>
            <RefreshCw className={`h-3.5 w-3.5 text-gray-600 ${loading || metricsLoading ? 'animate-spin' : ''}`} />
          </Button>

          <Button
            onClick={handleExport}
            disabled={exporting || loading}
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-lg border-gray-200 shrink-0 sm:hidden"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-gray-600" />}
          </Button>

          <Button
            onClick={handleExport}
            disabled={exporting || loading}
            className="h-9 text-xs font-bold rounded-lg hidden sm:flex shrink-0"
          >
            {exporting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-2 h-3.5 w-3.5" />}
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {/* SMART MATRIX ANALYTICS PANEL */}
      {showAnalytics && analytics && (
        <div className="flex flex-col gap-4 animate-in slide-in-from-top-4 duration-300">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="bg-emerald-50 border-emerald-100 shadow-sm rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="h-12 w-12 bg-emerald-100 rounded-full flex items-center justify-center shrink-0 border border-emerald-200 shadow-sm">
                  <Store className="w-6 h-6 text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Top Branch</p>
                  <p className="text-lg font-black text-emerald-900 leading-tight mt-0.5 truncate">{analytics.topBranch?.name || 'N/A'}</p>
                  <p className="text-[10px] font-medium text-emerald-700 mt-1">
                    ₹{analytics.topBranch?.revenue.toLocaleString() || '0'} from {analytics.topBranch?.count || 0} valid invoices
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-indigo-50 border-indigo-100 shadow-sm rounded-xl">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="h-12 w-12 bg-indigo-100 rounded-full flex items-center justify-center shrink-0 border border-indigo-200 shadow-sm">
                  <User className="w-6 h-6 text-indigo-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">Top Rainmaker</p>
                  <p className="text-lg font-black text-indigo-900 leading-tight mt-0.5 truncate">{analytics.topStaff?.name || 'N/A'}</p>
                  <p className="text-[10px] font-medium text-indigo-700 mt-1">
                    ₹{analytics.topStaff?.revenue.toLocaleString() || '0'} billed
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-blue-50 border-blue-100 shadow-sm rounded-xl hidden lg:block">
              <CardContent className="p-4 flex items-center gap-4">
                <div className="h-12 w-12 bg-blue-100 rounded-full flex items-center justify-center shrink-0 border border-blue-200 shadow-sm">
                  <Target className="w-6 h-6 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Highest AOV Branch</p>
                  <p className="text-lg font-black text-blue-900 leading-tight mt-0.5 truncate">{analytics.topAovBranch?.name || 'N/A'}</p>
                  <p className="text-[10px] font-medium text-blue-700 mt-1">
                    Avg Ticket: ₹{Math.round(analytics.topAovBranch?.revenue / analytics.topAovBranch?.count || 0).toLocaleString()}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-white border-gray-200 shadow-sm rounded-2xl overflow-hidden">
              <CardHeader className="p-4 pb-2 border-b border-gray-100 bg-gray-50/50">
                <CardTitle className="text-xs font-black uppercase tracking-widest text-gray-600 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-gray-400" /> Branch Leaderboard
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {analytics.branchLeaderboard.length === 0 ? (
                  <div className="text-center py-6 text-gray-400 text-xs font-medium">No valid sales data available.</div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-[220px] overflow-y-auto custom-scrollbar">
                    {analytics.branchLeaderboard.map((b, i) => (
                      <div key={i} className="p-3 hover:bg-gray-50 transition-colors">
                        <div className="flex justify-between items-end mb-1.5">
                          <span className="text-xs font-bold text-gray-800">{b.name}</span>
                          <span className="text-xs font-black text-emerald-600">₹{b.revenue.toLocaleString()}</span>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full rounded-full transition-all"
                            style={{ width: `${(b.revenue / analytics.maxBranchRev) * 100}%` }}
                          />
                        </div>
                        <p className="text-[9px] font-medium text-gray-400 mt-1.5 text-right">{b.count} valid invoices</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="bg-white border-gray-200 shadow-sm rounded-2xl overflow-hidden">
              <CardHeader className="p-4 pb-2 border-b border-gray-100 bg-gray-50/50">
                <CardTitle className="text-xs font-black uppercase tracking-widest text-gray-600 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-gray-400" /> Rainmaker Leaderboard
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {analytics.staffLeaderboard.length === 0 ? (
                  <div className="text-center py-6 text-gray-400 text-xs font-medium">No valid billing data available.</div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-[220px] overflow-y-auto custom-scrollbar">
                    {analytics.staffLeaderboard.map((s, i) => (
                      <div key={i} className="p-3 hover:bg-gray-50 transition-colors">
                        <div className="flex justify-between items-end mb-1.5">
                          <span className="text-xs font-bold text-gray-800">{s.name}</span>
                          <span className="text-xs font-black text-indigo-600">₹{s.revenue.toLocaleString()}</span>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-indigo-500 h-full rounded-full transition-all"
                            style={{ width: `${(s.revenue / analytics.maxStaffRev) * 100}%` }}
                          />
                        </div>
                        <p className="text-[9px] font-medium text-gray-400 mt-1.5 text-right">{s.count} valid transactions</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* COMPACT KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4">
        <Card className="shadow-none border-gray-200 bg-white rounded-xl">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1 flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-emerald-500 shrink-0" /> <span className="truncate">Valid Revenue</span>
            </p>
            {metricsLoading ? <Skeleton className="h-6 w-20" /> : <p className="text-lg sm:text-xl font-black text-gray-900 truncate">₹{metrics.totalRevenue.toLocaleString()}</p>}
          </CardContent>
        </Card>

        <Card className="shadow-none border-gray-200 bg-white rounded-xl">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1 flex items-center gap-1">
              <Receipt className="h-3 w-3 text-blue-500 shrink-0" /> <span className="truncate">Valid Invoices</span>
            </p>
            {metricsLoading ? <Skeleton className="h-6 w-12" /> : <p className="text-lg sm:text-xl font-black text-gray-900 truncate">{metrics.invoiceCount}</p>}
          </CardContent>
        </Card>

        <Card className="shadow-none border-gray-200 bg-white rounded-xl">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1 flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-amber-500 shrink-0" /> <span className="truncate">Avg Order</span>
            </p>
            {metricsLoading ? <Skeleton className="h-6 w-16" /> : <p className="text-lg sm:text-xl font-black text-gray-900 truncate">₹{metrics.avgOrderValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>}
          </CardContent>
        </Card>

        <Card className="shadow-none border-emerald-200 bg-emerald-50/50 rounded-xl">
          <CardContent className="p-3 sm:p-4">
            <p className="text-[9px] sm:text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1 flex items-center gap-1">
              <CreditCard className="h-3 w-3 shrink-0" /> <span className="truncate">Top Mode</span>
            </p>
            {metricsLoading ? <Skeleton className="h-6 w-16" /> : <p className="text-lg sm:text-xl font-black text-emerald-800 truncate">{metrics.topPaymentMode}</p>}
          </CardContent>
        </Card>
      </div>

      {/* DATA TABLE + PAGINATION */}
      <Card className="shadow-sm border-border bg-white rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50/50">
              <TableRow className="hover:bg-transparent border-gray-200">
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500 px-4">Invoice</TableHead>
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500">Customer</TableHead>
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500 hidden md:table-cell">Billed By</TableHead>
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500 hidden sm:table-cell">Location</TableHead>
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500 text-center">Mode</TableHead>
                <TableHead className="h-10 text-[11px] font-bold uppercase tracking-widest text-gray-500 text-right pr-4 sm:pr-6">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="border-gray-100">
                    <TableCell className="px-4 py-3"><Skeleton className="h-4 w-20" /><Skeleton className="h-3 w-24 mt-1.5" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell className="text-center"><Skeleton className="h-5 w-12 mx-auto rounded-full" /></TableCell>
                    <TableCell className="pr-4 sm:pr-6"><Skeleton className="h-4 w-16 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-gray-400">
                    <Receipt className="h-6 w-6 mx-auto mb-2 opacity-30" />
                    <p className="text-xs font-bold uppercase tracking-widest">No sales records</p>
                  </TableCell>
                </TableRow>
              ) : (
                data.map((inv) => {
                  const wName = warehouses.find((w) => w.id === inv.warehouse_id)?.name || '--'
                  const staffName =
                    inv.profiles?.full_name ||
                    (inv.user_id ? `Staff (${inv.user_id.substring(0, 5).toUpperCase()})` : 'System / Admin')
                  const isCancelled = inv.status === 'CANCELLED'

                  return (
                    <TableRow
                      key={inv.id}
                      className={`hover:bg-gray-50/50 transition-colors border-gray-100 ${
                        isCancelled ? 'opacity-60 bg-red-50/20 hover:bg-red-50/40' : ''
                      }`}
                    >
                      <TableCell className="px-4 py-2.5 sm:py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[13px] font-black text-gray-900">{inv.invoice_number}</span>
                          {isCancelled && (
                            <Badge variant="outline" className="h-4 px-1 text-[9px] bg-red-100 text-red-600 border-red-200 uppercase tracking-widest">
                              Voided
                            </Badge>
                          )}
                        </div>
                        <div className="text-[10px] text-gray-400 font-bold tracking-tighter">
                          {format(new Date(inv.created_at), 'dd MMM yy, HH:mm')}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-bold text-gray-700">{inv.customers?.full_name || 'Walk-in'}</div>
                        <div className="text-[10px] text-gray-400 font-medium">{inv.customers?.phone || '--'}</div>
                      </TableCell>
                      <TableCell className="text-xs text-gray-500 font-semibold hidden md:table-cell">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3 h-3 text-gray-400" />
                          {staffName}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-gray-500 font-medium hidden sm:table-cell">
                        {wName}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="px-2 py-0.5 rounded text-[9px] font-black bg-gray-100 text-gray-600 uppercase tracking-widest">
                          {inv.payment_mode || 'Cash'}
                        </span>
                      </TableCell>
                      <TableCell
                        className={`text-right font-black pr-4 sm:pr-6 text-[13px] sm:text-sm ${
                          isCancelled ? 'text-gray-400 line-through' : 'text-emerald-600'
                        }`}
                      >
                        ₹{inv.final_total?.toLocaleString() || '0'}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* PAGINATION FOOTER */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-gray-100 bg-gray-50/40">
          <div className="flex items-center gap-3 text-xs text-gray-500 font-medium">
            <span>
              Showing <span className="font-bold text-gray-800">{showingFrom}–{showingTo}</span> of{' '}
              <span className="font-bold text-gray-800">{totalCount.toLocaleString()}</span> records
            </span>

            <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
              <SelectTrigger className="h-7 w-[82px] text-[11px] font-bold bg-white border-gray-200 rounded-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 / pg</SelectItem>
                <SelectItem value="50">50 / pg</SelectItem>
                <SelectItem value="100">100 / pg</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs font-bold rounded-lg border-gray-200"
              disabled={currentPage <= 1 || loading}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              Prev
            </Button>

            <span className="text-xs font-bold text-gray-700 px-2">
              Page {currentPage} of {totalPages}
            </span>

            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs font-bold rounded-lg border-gray-200"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}