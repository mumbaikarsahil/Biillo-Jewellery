"use client"

import React, { useEffect, useState, useMemo, useRef } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/hooks/useAuth'
import { useReactToPrint } from 'react-to-print'
import QRCode from 'react-qr-code'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import {
  Loader2, FileText, CheckCircle2, CalendarDays, IndianRupee, X,
  Store, Package, ListOrdered, Hash, ArrowLeft, ChevronRight, ChevronDown, RefreshCw, User, Eye, Truck, Gift, Printer, QrCode as QrCodeIcon, Download, PlusCircle, Search, Calendar, Users, BookmarkCheck, Receipt, SlidersHorizontal
} from 'lucide-react'
import { addMonths, format, isWithinInterval, parseISO, startOfDay, endOfDay } from 'date-fns'

interface VoucherCode {
  id: string;
  code: string;
}

export default function DistributeVouchersPage() {
  const { appUser } = useAuth()

  const [distributors, setDistributors] = useState<any[]>([])
  const [batches, setBatches] = useState<any[]>([])
  const [challans, setChallans] = useState<any[]>([])
  const [agents, setAgents] = useState<any[]>([])
  const [referencePersons, setReferencePersons] = useState<any[]>([])
  const [salesExecutives, setSalesExecutives] = useState<any[]>([])
  const [incentiveProfileId, setIncentiveProfileId] = useState<string>('none')
  const [isExecPopoverOpen, setIsExecPopoverOpen] = useState(false)
  const [execSearchQuery, setExecSearchQuery] = useState('')
  const [bookings, setBookings] = useState<any[]>([])
  const [companyData, setCompanyData] = useState<any>(null)

  const [allocationType, setAllocationType] = useState<'vendor' | 'event'>('vendor')
  const [distributorId, setDistributorId] = useState('')
  const [referencePersonId, setReferencePersonId] = useState('none')
  const [showLegacyRef, setShowLegacyRef] = useState(false)
  const [selectedBooking, setSelectedBooking] = useState('none')
  const [paymentMode, setPaymentMode] = useState<string>('Pending')
  const [eventName, setEventName] = useState('')
  const [selectedBatch, setSelectedBatch] = useState('')
  const [quantity, setQuantity] = useState('')
  const [validityMonths, setValidityMonths] = useState('1')
  const [customExpiry, setCustomExpiry] = useState('')
  const [totalFee, setTotalFee] = useState('')
  const [deliveryAgent, setDeliveryAgent] = useState('')
  const [isBirthdayRedemption, setIsBirthdayRedemption] = useState(false)

  const [searchEntity, setSearchEntity] = useState<string>('')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [activeTab, setActiveTab] = useState('pending')

  const [availableVouchers, setAvailableVouchers] = useState<VoucherCode[]>([])
  const [isLoadingVouchers, setIsLoadingVouchers] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const [sequenceMode, setSequenceMode] = useState<'auto' | 'custom'>('auto')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const [isNewDistModalOpen, setIsNewDistModalOpen] = useState(false)
  const [isSubmittingDist, setIsSubmittingDist] = useState(false)

  const [selectedDistributor, setSelectedDistributor] = useState<any>(null)
  const [isDistPopoverOpen, setIsDistPopoverOpen] = useState(false)
  const [distSearchQuery, setDistSearchQuery] = useState('')
  const [isSearchingDist, setIsSearchingDist] = useState(false)

  const [newDistData, setNewDistData] = useState({
    distributor_name: '',
    contact_person: '',
    phone: '',
    address: '',
    distributor_type: 'external_shop',
    area_location: '',
    business_category: '',
    partner_level: 'Standard',
  })

  const [viewChallan, setViewChallan] = useState<any>(null)
  const [viewSequence, setViewSequence] = useState<{ start: string, end: string } | null>(null)
  const [isLoadingSequence, setIsLoadingSequence] = useState(false)
  const [docMode, setDocMode] = useState<'challan' | 'gst_invoice'>('challan')
  const [showBillCustomize, setShowBillCustomize] = useState(false)
  const [billConfig, setBillConfig] = useState({
    docNumber: '',
    docDate: '',
    sellerName: '',
    sellerAddress: '',
    sellerGstin: '',
    buyerName: '',
    buyerContact: '',
    buyerPhone: '',
    buyerAddress: '',
    buyerGstin: '',
    itemDescription: 'Vouchers (Gift/Discount Booklets)',
    hsnSac: '998399',
    gstRate: '18',
    taxType: 'CGST_SGST' as 'CGST_SGST' | 'IGST',
    taxMode: 'inclusive' as 'inclusive' | 'exclusive',
    amount: '0',
    notes: '',
  })

  // Auto-populate editable bill fields whenever a challan is opened
  useEffect(() => {
    if (!viewChallan) return
    const shortRef = viewChallan.id?.slice(0, 8).toUpperCase() || ''
    setDocMode('challan')
    setShowBillCustomize(false)
    setBillConfig({
      docNumber: `INV-${shortRef}`,
      docDate: format(new Date(viewChallan.created_at), 'yyyy-MM-dd'),
      sellerName: companyData?.trade_name || companyData?.legal_name || 'COMPANY NAME',
      sellerAddress: companyData?.address_line1 || 'Head Office / Central Dispatch',
      sellerGstin: companyData?.gstin || '',
      buyerName: viewChallan.event_name
        ? `Event: ${viewChallan.event_name}`
        : viewChallan.voucher_distributors?.distributor_name || '',
      buyerContact: viewChallan.voucher_distributors?.contact_person || '',
      buyerPhone: viewChallan.voucher_distributors?.phone || '',
      buyerAddress: viewChallan.voucher_distributors?.address || '',
      buyerGstin: viewChallan.voucher_distributors?.gstin || '',
      itemDescription: 'Voucher Distribution / Handling Charges',
      hsnSac: '998399',
      gstRate: '18',
      taxType: 'CGST_SGST',
      taxMode: 'inclusive',
      amount: String(viewChallan.total_amount || 0),
      notes: '',
    })
  }, [viewChallan, companyData])

  // Live GST Breakdown Calculation
  const gstSummary = useMemo(() => {
    const amt = parseFloat(billConfig.amount) || 0
    const rate = parseFloat(billConfig.gstRate) || 0
    let taxable = amt
    let totalTax = 0
    let grandTotal = amt

    if (rate > 0) {
      if (billConfig.taxMode === 'inclusive') {
        taxable = amt / (1 + rate / 100)
        totalTax = amt - taxable
        grandTotal = amt
      } else {
        taxable = amt
        totalTax = amt * (rate / 100)
        grandTotal = amt + totalTax
      }
    }

    const halfTax = totalTax / 2
    return {
      taxable,
      totalTax,
      cgst: billConfig.taxType === 'CGST_SGST' ? halfTax : 0,
      sgst: billConfig.taxType === 'CGST_SGST' ? halfTax : 0,
      igst: billConfig.taxType === 'IGST' ? totalTax : 0,
      grandTotal,
      rate,
    }
  }, [billConfig.amount, billConfig.gstRate, billConfig.taxMode, billConfig.taxType])

  const [eventQrData, setEventQrData] = useState<{ url: string, prefix: string, count: number } | null>(null)

  const printRef = useRef<HTMLDivElement>(null)
  const handlePrintChallan = useReactToPrint({
    contentRef: printRef,
    documentTitle: viewChallan
      ? `${docMode === 'gst_invoice' ? 'GST_Invoice' : 'Delivery_Challan'}_${viewChallan.id.slice(0, 8)}`
      : 'Document'
  })

  const tablePrintRef = useRef<HTMLDivElement>(null)
  const [isPreparingPrint, setIsPreparingPrint] = useState(false)
  const [reportSequences, setReportSequences] = useState<Record<string, { start: string, end: string }>>({})

  const executePrint = useReactToPrint({
    contentRef: tablePrintRef,
    documentTitle: `Distribution_Report_${activeTab}_${format(new Date(), 'dd-MM-yyyy')}`
  })

  // Resolve Reference / Intro Agent Name for any challan record
  const getReferencePersonName = (challan: any) => {
    if (!challan) return null
    if (challan.voucher_reference_persons?.name) {
      return challan.voucher_reference_persons.name
    }
    if (challan.reference_person_id) {
      const found = referencePersons.find(rp => rp.id === challan.reference_person_id)
      return found ? found.name : null
    }
    return null
  }

  const getSalesExecName = (challan: any) => {
    if (!challan) return null
    if (challan.incentive_profile) {
      return challan.incentive_profile.profiles?.full_name || challan.incentive_profile.full_name || null
    }
    if (challan.sales_executive?.full_name) return challan.sales_executive.full_name
    if (challan.incentive_profile_id) {
      const found = salesExecutives.find(se => se.id === challan.incentive_profile_id)
      return found?.profiles?.full_name || found?.full_name || null
    }
    if (challan.sales_executive_id) {
      const found = salesExecutives.find(se => se.user_id === challan.sales_executive_id)
      return found?.profiles?.full_name || found?.full_name || null
    }
    return null
  }

  const selectedExecutive = useMemo(
    () => salesExecutives.find((se) => se.id === incentiveProfileId) || null,
    [salesExecutives, incentiveProfileId]
  )

  const filteredExecutives = useMemo(() => {
    const q = execSearchQuery.trim().toLowerCase()
    if (!q) return salesExecutives
    return salesExecutives.filter((se) => {
      const name = (se.profiles?.full_name || se.full_name || '').toLowerCase()
      const phone = (se.phone || '').toLowerCase()
      const type = (se.member_type || '').toLowerCase()
      const level = (se.current_level || '').toLowerCase()
      return name.includes(q) || phone.includes(q) || type.includes(q) || level.includes(q)
    })
  }, [salesExecutives, execSearchQuery])

  // Server-side debounced search for Distributors (bypasses 1000-row limit)
  useEffect(() => {
    if (!appUser?.company_id) return
    const timer = setTimeout(async () => {
      setIsSearchingDist(true)
      try {
        let q = supabase
          .from('voucher_distributors')
          .select('*')
          .eq('company_id', appUser.company_id)
          .order('distributor_name', { ascending: true })
          .limit(50)

        const term = distSearchQuery.trim()
        if (term) {
          q = q.or(
            `distributor_name.ilike.%${term}%,phone.ilike.%${term}%,area_location.ilike.%${term}%,contact_person.ilike.%${term}%`
          )
        }

        const { data } = await q
        if (data) setDistributors(data)
      } finally {
        setIsSearchingDist(false)
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [appUser?.company_id, distSearchQuery])

  // Auto-link booking -> distributor
  useEffect(() => {
    if (selectedBooking !== 'none') {
      const booking = bookings.find(b => b.id === selectedBooking)
      if (booking) {
        setDistributorId(booking.distributor_id)
        const remaining = booking.requested_quantity - booking.fulfilled_quantity
        setQuantity(remaining.toString())

        const existing = distributors.find(d => d.id === booking.distributor_id)
        if (existing) {
          setSelectedDistributor(existing)
        } else {
          supabase
            .from('voucher_distributors')
            .select('*')
            .eq('id', booking.distributor_id)
            .single()
            .then(({ data }) => { if (data) setSelectedDistributor(data) })
        }
      }
    }
  }, [selectedBooking, bookings])

  const handlePrepareAndPrint = async () => {
    if (filteredChallans.length === 0) return toast.error("No data to print.")
    setIsPreparingPrint(true)
    const loadingToast = toast.loading("Preparing PDF Report...")

    try {
      const challanIds = filteredChallans.map(c => c.id)

      if (challanIds.length === 0) {
        toast.dismiss(loadingToast)
        toast.error("No valid challans found for this filter.")
        setIsPreparingPrint(false)
        return
      }
      const { data: voucherData, error } = await supabase
        .from('vouchers')
        .select('code, distribution_id')
        .in('distribution_id', challanIds)
        .order('code', { ascending: true })

      if (error) throw error

      const sequenceMap: Record<string, { start: string, end: string }> = {}
      filteredChallans.forEach(c => {
        const challanVouchers = (voucherData || []).filter(v => v.distribution_id === c.id)
        if (challanVouchers.length > 0) {
          sequenceMap[c.id] = {
            start: challanVouchers[0].code,
            end: challanVouchers[challanVouchers.length - 1].code
          }
        } else {
          sequenceMap[c.id] = { start: 'N/A', end: 'N/A' }
        }
      })

      setReportSequences(sequenceMap)
      toast.dismiss(loadingToast)

      setTimeout(() => {
        executePrint()
        setIsPreparingPrint(false)
      }, 300)

    } catch (err) {
      toast.dismiss(loadingToast)
      toast.error("Failed to prepare PDF.")
      setIsPreparingPrint(false)
    }
  }

  const fetchData = async () => {
    if (!appUser?.company_id) return
    setIsLoading(true)
    try {
      const { data: comp } = await supabase.from('companies').select('*').eq('id', appUser.company_id).single()
      if (comp) setCompanyData(comp)

      const { data: agentData } = await supabase.from('delivery_agents').select('*').eq('company_id', appUser.company_id).order('name')
      if (agentData) setAgents(agentData)

      const { data: refData } = await supabase.from('voucher_reference_persons').select('*').eq('company_id', appUser.company_id).order('name')
      if (refData) setReferencePersons(refData)

      const { data: execData } = await supabase
        .from('voucher_incentive_profiles')
        .select('id, user_id, full_name, phone, member_type, current_level, profiles!user_id(id, full_name, role)')
        .eq('company_id', appUser.company_id)
        .eq('is_eligible', true)
        .order('full_name', { ascending: true })
      if (execData) setSalesExecutives(execData)

      const { data: bData } = await supabase.from('voucher_bookings').select('*').eq('company_id', appUser.company_id).neq('status', 'completed').order('created_at', { ascending: false })
      if (bData) setBookings(bData)

      const { data: batchData } = await supabase
        .from("voucher_batches")
        .select(`id, batch_no, prefix, discount_value, handling_fee, status`)
        .eq('company_id', appUser.company_id)
        .order('created_at', { ascending: false })

      if (batchData) {
        const formattedBatchesRaw = await Promise.all(
          batchData.map(async (b) => {
            const { count } = await supabase
              .from('vouchers')
              .select('id', { count: 'exact', head: true })
              .eq('batch_id', b.id)
              .eq('status', 'in_stock')

            return {
              id: b.id, batch_no: b.batch_no, prefix: b.prefix, discount_value: b.discount_value, handling_fee: b.handling_fee || 0, available_stock: count || 0
            }
          })
        )
        setBatches(formattedBatchesRaw.filter(b => b.available_stock > 0))
      }

      const { data: records } = await supabase
        .from('voucher_distributions')
        .select(`
          *,
          voucher_distributors(*),
          voucher_reference_persons(id, name),
          sales_executive:profiles!sales_executive_id(id, full_name),
          incentive_profile:voucher_incentive_profiles!incentive_profile_id(id, full_name, member_type, profiles!user_id(full_name))
        `)
        .eq('company_id', appUser.company_id)
        .order('created_at', { ascending: false })
      if (records) setChallans(records)

    } catch (err) {
      toast.error('Failed to load data')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [appUser])

  useEffect(() => {
    if (!selectedBatch) {
      setAvailableVouchers([])
      setQuantity("")
      setCustomStart("")
      setCustomEnd("")
      return
    }

    const fetchVoucherSequence = async () => {
      setIsLoadingVouchers(true)
      try {
        let allData: VoucherCode[] = []
        let hasMore = true
        let page = 0
        const limit = 1000

        while (hasMore) {
          const { data, error } = await supabase
            .from("vouchers")
            .select("id, code")
            .eq("batch_id", selectedBatch)
            .eq("status", "in_stock")
            .order("code", { ascending: true })
            .range(page * limit, (page + 1) * limit - 1)

          if (error) throw error

          if (data && data.length > 0) {
            allData = [...allData, ...data]
            page++
            if (data.length < limit) hasMore = false
          } else {
            hasMore = false
          }
        }

        setAvailableVouchers(allData)
        if (selectedBooking === 'none') setQuantity("")
        setCustomStart("")
        setCustomEnd("")
      } catch (error: any) {
        toast.error("Error fetching sequence: " + error.message)
      } finally {
        setIsLoadingVouchers(false)
      }
    }

    fetchVoucherSequence()
  }, [selectedBatch])

  useEffect(() => {
    if (sequenceMode === 'custom' && customStart && parseInt(quantity) > 0) {
      const idx = availableVouchers.findIndex(v => v.code.toLowerCase() === customStart.toLowerCase())
      if (idx !== -1 && idx + parseInt(quantity) <= availableVouchers.length) {
        setCustomEnd(availableVouchers[idx + parseInt(quantity) - 1].code)
      } else {
        setCustomEnd('')
      }
    }
  }, [quantity, sequenceMode, customStart, availableVouchers])

  const filteredChallans = useMemo(() => {
    let result = challans.filter(c => {
      if (activeTab === 'pending') return c.payment_mode === 'Pending' && !c.event_name
      if (activeTab === 'cash') return c.payment_mode === 'Cash' && !c.event_name
      if (activeTab === 'received') return c.payment_mode === 'Cash (Received)' && !c.event_name
      if (activeTab === 'events') return c.event_name != null
      return true
    })

    if (searchEntity.trim()) {
      const q = searchEntity.trim().toLowerCase()
      result = result.filter(c => {
        const distName = c.voucher_distributors?.distributor_name?.toLowerCase() || ''
        const evName = c.event_name?.toLowerCase() || ''
        const refName = (getReferencePersonName(c) || '').toLowerCase()
        const execName = (getSalesExecName(c) || '').toLowerCase()
        return distName.includes(q) || evName.includes(q) || refName.includes(q) || execName.includes(q)
      })
    }

    if (dateFrom || dateTo) {
      result = result.filter((challan) => {
        const itemDate = parseISO(challan.created_at)
        const start = dateFrom ? startOfDay(parseISO(dateFrom)) : new Date('2000-01-01')
        const end = dateTo ? endOfDay(parseISO(dateTo)) : new Date('2100-01-01')
        return isWithinInterval(itemDate, { start, end })
      })
    }
    return result
  }, [challans, activeTab, searchEntity, dateFrom, dateTo, referencePersons, salesExecutives])

  const exportToCSV = async () => {
    if (filteredChallans.length === 0) return toast.error("No data to export")
    const loadingToast = toast.loading("Fetching sequences and preparing export...")

    try {
      const challanIds = filteredChallans.map(c => c.id)
      if (challanIds.length === 0) {
        toast.dismiss(loadingToast)
        toast.error("No valid challans found for this filter.")
        return
      }
      const { data: voucherData, error } = await supabase
        .from('vouchers')
        .select('code, distribution_id')
        .in('distribution_id', challanIds)
        .order('code', { ascending: true })

      if (error) throw error

      const sequenceMap: Record<string, { start: string, end: string }> = {}
      filteredChallans.forEach(c => {
        const challanVouchers = (voucherData || []).filter(v => v.distribution_id === c.id)
        if (challanVouchers.length > 0) {
          sequenceMap[c.id] = { start: challanVouchers[0].code, end: challanVouchers[challanVouchers.length - 1].code }
        } else {
          sequenceMap[c.id] = { start: 'N/A', end: 'N/A' }
        }
      })

      const headers = ['Date', 'Type/Name', 'Incentive Member', 'Legacy Intro Agent', 'Quantity', 'Fee Amount (₹)', 'Payment Mode', 'Delivery Status', 'Expiry Date', 'Sequence Start', 'Sequence End']

      const csvData = filteredChallans.map(c => [
        format(new Date(c.created_at), 'dd-MM-yyyy'),
        `"${c.event_name ? `Event: ${c.event_name}` : c.voucher_distributors?.distributor_name || 'N/A'}"`,
        `"${getSalesExecName(c) || 'None'}"`,
        `"${getReferencePersonName(c) || 'None'}"`,
        c.quantity,
        c.total_amount || 0,
        c.payment_mode,
        c.delivery_status.toUpperCase(),
        c.expiry_date ? format(new Date(c.expiry_date), 'dd-MM-yyyy') : 'N/A',
        sequenceMap[c.id]?.start || 'N/A',
        sequenceMap[c.id]?.end || 'N/A'
      ])

      csvData.push([], [], ['Powered By Biillo ERP'])

      const csvContent = [headers.join(','), ...csvData.map(row => row.join(','))].join('\n')
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.setAttribute("download", `Distributions_${activeTab}_${format(new Date(), 'dd-MM-yyyy')}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)

      toast.dismiss(loadingToast)
      toast.success("Export downloaded successfully!")
    } catch (err) {
      toast.dismiss(loadingToast)
      toast.error("Failed to generate export data.")
    }
  }

  const handleQuantityChange = (val: string) => {
    if (!val) {
      setQuantity("")
      return
    }
    const num = parseInt(val)
    const maxAvailable = availableVouchers.length

    let maxAllowed = maxAvailable
    if (selectedBooking !== 'none') {
      const booking = bookings.find(b => b.id === selectedBooking)
      if (booking) {
        const remaining = booking.requested_quantity - booking.fulfilled_quantity
        maxAllowed = Math.min(maxAvailable, remaining)
      }
    }

    if (sequenceMode === 'auto') {
      if (num > maxAllowed) {
        setQuantity(maxAllowed.toString())
        toast.info(`Quantity adjusted to max allowed (${maxAllowed}).`)
      } else {
        setQuantity(val)
      }
    } else {
      setQuantity(val)
    }
  }

  const handleCustomStartChange = (val: string) => {
    setCustomStart(val)
    const idx = availableVouchers.findIndex(v => v.code.toLowerCase() === val.toLowerCase())
    const num = parseInt(quantity) || 0
    if (idx !== -1 && num > 0 && idx + num <= availableVouchers.length) {
      setCustomEnd(availableVouchers[idx + num - 1].code)
    } else {
      setCustomEnd('')
    }
  }

  const handleCustomEndChange = (val: string) => {
    setCustomEnd(val)
    const idx = availableVouchers.findIndex(v => v.code.toLowerCase() === val.toLowerCase())
    const num = parseInt(quantity) || 0
    if (idx !== -1 && num > 0 && idx - num + 1 >= 0) {
      setCustomStart(availableVouchers[idx - num + 1].code)
    } else {
      setCustomStart('')
    }
  }

  const { numQuantity, isValidQuantity, startCode, endCode, vouchersToUpdate, sequenceError } = useMemo(() => {
    const num = parseInt(quantity) || 0
    if (num <= 0) return { numQuantity: num, isValidQuantity: false, startCode: "---", endCode: "---", vouchersToUpdate: [], sequenceError: "Enter a valid quantity." }

    if (sequenceMode === 'auto') {
      if (num > availableVouchers.length) return { numQuantity: num, isValidQuantity: false, startCode: "---", endCode: "---", vouchersToUpdate: [], sequenceError: "Quantity exceeds available stock." }
      const toUpdate = availableVouchers.slice(0, num)
      return { numQuantity: num, isValidQuantity: true, startCode: toUpdate[0]?.code, endCode: toUpdate[toUpdate.length - 1]?.code, vouchersToUpdate: toUpdate, sequenceError: "" }
    } else {
      const idx = availableVouchers.findIndex(v => v.code.toLowerCase() === customStart.toLowerCase())
      if (idx === -1) return { numQuantity: num, isValidQuantity: false, startCode: "---", endCode: "---", vouchersToUpdate: [], sequenceError: "Start code not found in available stock." }
      if (idx + num > availableVouchers.length) return { numQuantity: num, isValidQuantity: false, startCode: "---", endCode: "---", vouchersToUpdate: [], sequenceError: "Not enough contiguous stock from this start code." }

      const toUpdate = availableVouchers.slice(idx, idx + num)
      return { numQuantity: num, isValidQuantity: true, startCode: toUpdate[0]?.code, endCode: toUpdate[toUpdate.length - 1]?.code, vouchersToUpdate: toUpdate, sequenceError: "" }
    }
  }, [quantity, availableVouchers, sequenceMode, customStart])

  const handleProcessAllocation = async () => {
    if (!selectedBatch) return toast.error("Select a source batch")
    if (!isValidQuantity) return toast.error(sequenceError || `Please check the quantity and sequence range.`)

    if (allocationType === 'vendor') {
      if (!distributorId) return toast.error("Select a distributor")
      if (!totalFee || parseFloat(totalFee) < 0) return toast.error("Enter a valid total handling fee")
    } else if (allocationType === 'event') {
      if (!eventName.trim()) return toast.error("Event Name is required")
    }

    let finalExpiryDate = ''
    if (validityMonths === 'custom') {
      if (!customExpiry) return toast.error("Select a custom expiry date")
      finalExpiryDate = customExpiry
    } else {
      const months = parseInt(validityMonths)
      finalExpiryDate = format(addMonths(new Date(), months), 'yyyy-MM-dd')
    }

    setIsSubmitting(true)
    try {
      const voucherIds = vouchersToUpdate.map(v => v.id)
      const selectedRefPerson = referencePersonId !== 'none' ? referencePersonId : null
      const activeBookingId = selectedBooking !== 'none' ? selectedBooking : null
      const selectedIncentiveProfile =
        allocationType === 'vendor' && incentiveProfileId !== 'none'
          ? salesExecutives.find(se => se.id === incentiveProfileId) || null
          : null

      const { data: challan, error: challanErr } = await supabase
        .from('voucher_distributions')
        .insert({
          company_id: appUser?.company_id,
          distributor_id: allocationType === 'vendor' ? distributorId : null,
          booking_id: allocationType === 'vendor' ? activeBookingId : null,
          event_name: allocationType === 'event' ? eventName : null,
          reference_person_id: selectedRefPerson,
          incentive_profile_id: selectedIncentiveProfile ? selectedIncentiveProfile.id : null,
          sales_executive_id: selectedIncentiveProfile?.user_id || null,
          quantity: numQuantity,
          total_amount: allocationType === 'vendor' ? parseFloat(totalFee) : 0,
          payment_mode: allocationType === 'vendor' ? paymentMode : 'N/A',
          delivery_status: allocationType === 'vendor' ? 'pending' : 'delivered',
          payment_status: allocationType === 'vendor' ? (paymentMode === 'Pending' ? 'pending' : 'paid') : 'paid',
          payment_received_at: (allocationType === 'vendor' && paymentMode === 'Cash (Received)') ? new Date().toISOString() : null,
          expiry_date: finalExpiryDate,
          delivery_agent: (allocationType === 'vendor' && deliveryAgent && deliveryAgent !== 'none') ? deliveryAgent : null,
          is_birthday_redemption: isBirthdayRedemption
        })
        .select(`
          *,
          voucher_distributors(*),
          voucher_reference_persons(id, name),
          sales_executive:profiles!sales_executive_id(id, full_name),
          incentive_profile:voucher_incentive_profiles!incentive_profile_id(id, full_name, member_type, profiles!user_id(full_name))
        `)
        .single()

      if (challanErr) throw challanErr

      const chunkSize = 20

      if (allocationType === 'vendor') {
        if (activeBookingId) {
          const booking = bookings.find(b => b.id === activeBookingId)
          if (booking) {
            const newFulfilled = booking.fulfilled_quantity + numQuantity
            const newStatus = newFulfilled >= booking.requested_quantity ? 'completed' : 'partially_fulfilled'
            await supabase.from('voucher_bookings').update({
              fulfilled_quantity: newFulfilled,
              status: newStatus
            }).eq('id', activeBookingId)
          }
        }

        for (let i = 0; i < voucherIds.length; i += chunkSize) {
          const chunk = voucherIds.slice(i, i + chunkSize)
          const { error: updateErr } = await supabase
            .from('vouchers')
            .update({
              status: 'distributed',
              distributor_id: distributorId,
              distribution_id: challan.id,
              reference_person_id: selectedRefPerson,
              is_event_voucher: false,
              expiry_date: finalExpiryDate,
              distributed_at: new Date().toISOString(),
              is_birthday_redemption: isBirthdayRedemption
            })
            .in('id', chunk)

          if (updateErr) throw updateErr
        }

        toast.success("Delivery Challan Generated!", {
          description: `Successfully issued ${numQuantity} vouchers (${startCode} to ${endCode}).`
        })

        setViewChallan(challan)
        setViewSequence({ start: startCode, end: endCode })

      } else {
        for (let i = 0; i < voucherIds.length; i += chunkSize) {
          const chunk = voucherIds.slice(i, i + chunkSize)
          const { error: updateErr } = await supabase
            .from('vouchers')
            .update({
              status: 'unclaimed',
              distribution_id: challan.id,
              reference_person_id: selectedRefPerson,
              is_event_voucher: true,
              event_name: eventName,
              expiry_date: finalExpiryDate,
              is_birthday_redemption: isBirthdayRedemption
            })
            .in('id', chunk)

          if (updateErr) throw updateErr
        }

        const detectedPrefix = startCode.replace(/[0-9]/g, '') || startCode.substring(0, 1)
        const eventUrl = `${window.location.origin}/event/${detectedPrefix}`

        toast.success("Allocated to Digital Event Pool!", {
          description: `${numQuantity} vouchers are now live for QR claims.`
        })

        setEventQrData({ url: eventUrl, prefix: detectedPrefix, count: numQuantity })
      }

      setQuantity('')
      setTotalFee('')
      setDistributorId('')
      setSelectedDistributor(null)
      setSelectedBooking('none')
      setReferencePersonId('none')
      setPaymentMode('Pending')
      setEventName('')
      setSelectedBatch('')
      setDeliveryAgent('')
      setCustomStart('')
      setCustomEnd('')
      setSequenceMode('auto')
      setIsBirthdayRedemption(false)
      setIncentiveProfileId('none')
      fetchData()

    } catch (err: any) {
      toast.error(err.message || "Failed to process allocation")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdatePaymentMode = async (challanId: string, newMode: string) => {
    try {
      await supabase.from('voucher_distributions').update({
        payment_mode: newMode,
        payment_status: newMode === 'Pending' ? 'pending' : 'paid',
        payment_received_at: newMode.includes('Received') ? new Date().toISOString() : null
      }).eq('id', challanId)
      toast.success(`Payment updated to ${newMode}`)
      fetchData()
    } catch (err) {
      toast.error("Failed to update payment")
    }
  }

  const handleUpdateDeliveryStatus = async (challanId: string, newStatus: string) => {
    try {
      await supabase.from('voucher_distributions').update({ delivery_status: newStatus }).eq('id', challanId)
      toast.success(`Delivery marked as ${newStatus}`)
      fetchData()
    } catch (err) {
      toast.error("Failed to update delivery status")
    }
  }

  const handleDownloadQr = () => {
    const svg = document.getElementById("event-qr-code")
    if (!svg) return

    const svgData = new XMLSerializer().serializeToString(svg)
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    const img = new Image()

    img.onload = () => {
      const padding = 24
      canvas.width = img.width + (padding * 2)
      canvas.height = img.height + (padding * 2)

      if (ctx) {
        ctx.fillStyle = "white"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, padding, padding)
      }

      const pngFile = canvas.toDataURL("image/png")
      const downloadLink = document.createElement("a")
      downloadLink.download = `Ossam_Event_QR_${eventQrData?.prefix}.png`
      downloadLink.href = pngFile
      downloadLink.click()
    }
    img.src = `data:image/svg+xml;base64,${btoa(svgData)}`
  }

  const handleCreateDistributor = async () => {
    if (!newDistData.distributor_name.trim()) return toast.error("Distributor name is required")
    setIsSubmittingDist(true)
    try {
      const payload = {
        company_id: appUser?.company_id,
        distributor_name: newDistData.distributor_name.trim(),
        contact_person: newDistData.contact_person.trim(),
        phone: newDistData.phone.trim(),
        address: newDistData.address.trim(),
        distributor_type: newDistData.distributor_type,
        area_location: newDistData.area_location.trim(),
        business_category: newDistData.business_category.trim(),
        partner_level: newDistData.partner_level,
      }

      const { data, error } = await supabase
        .from('voucher_distributors')
        .insert(payload)
        .select()
        .single()

      if (error) throw error

      toast.success("Distributor added successfully!")
      setDistributors(prev => [data, ...prev])
      setDistributorId(data.id)
      setSelectedDistributor(data)
      setDistSearchQuery('')
      setIsNewDistModalOpen(false)
      setNewDistData({
        distributor_name: '',
        contact_person: '',
        phone: '',
        address: '',
        distributor_type: 'external_shop',
        area_location: '',
        business_category: '',
        partner_level: 'Standard',
      })
    } catch (e: any) {
      toast.error(e.message || "Failed to create distributor")
    } finally {
      setIsSubmittingDist(false)
    }
  }

  const handleViewChallan = async (challan: any) => {
    setViewChallan(challan)
    setViewSequence(null)
    setIsLoadingSequence(true)
    try {
      const { data, error } = await supabase
        .from('vouchers')
        .select('code')
        .eq('distribution_id', challan.id)
        .order('code', { ascending: true })

      if (error) throw error

      if (data && data.length > 0) {
        setViewSequence({
          start: data[0].code,
          end: data[data.length - 1].code
        })
      } else {
        setViewSequence({ start: 'N/A', end: 'N/A' })
      }
    } catch (err) {
      toast.error("Could not load voucher sequence.")
    } finally {
      setIsLoadingSequence(false)
    }
  }

  if (isLoading) {
    return <div className="p-8 flex justify-center min-h-screen bg-[#fafafa] items-center"><Loader2 className="w-8 h-8 animate-spin text-zinc-400" /></div>
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#fafafa] font-sans">

      <header className="sticky top-0 z-40 w-full bg-white/80 backdrop-blur-md border-b border-zinc-200 px-4 h-12 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3 overflow-hidden">
          <Link href="/vouchers">
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md hover:bg-zinc-100 transition-colors">
              <ArrowLeft className="h-4 w-4 text-zinc-500" />
            </Button>
          </Link>
          <Separator orientation="vertical" className="h-4 hidden sm:block" />
          <nav className="hidden sm:flex items-center gap-1.5 text-[13px] whitespace-nowrap overflow-hidden">
            <Link href="/vouchers" className="text-zinc-500 hover:text-zinc-900 transition-colors font-medium">Vouchers</Link>
            <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
            <span className="font-semibold text-zinc-900 select-none">Distribution Allocation</span>
          </nav>
          <span className="sm:hidden font-semibold text-zinc-900 text-sm">Distribute Vouchers</span>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-medium text-zinc-500 hover:text-zinc-900" onClick={fetchData}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </header>

      <main className="p-3 sm:p-4 md:p-6 lg:p-6 max-w-[1400px] w-full mx-auto animate-in fade-in duration-500">

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 items-start">

          <Card className="lg:col-span-5 xl:col-span-4 border-zinc-200/60 shadow-sm bg-white lg:sticky lg:top-16 flex flex-col h-auto lg:max-h-[calc(100vh-5rem)] overflow-hidden">

            <CardHeader className="bg-zinc-50/50 border-b border-zinc-100 p-4 shrink-0">
              <Tabs value={allocationType} onValueChange={(v: any) => setAllocationType(v)} className="w-full">
                <TabsList className="w-full grid grid-cols-2 bg-zinc-200/50 p-1">
                  <TabsTrigger value="vendor" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:shadow-sm">
                    <Store className="w-3.5 h-3.5 mr-1.5" /> Vendor / Branch
                  </TabsTrigger>
                  <TabsTrigger value="event" className="text-xs font-semibold data-[state=active]:bg-white data-[state=active]:shadow-sm">
                    <QrCodeIcon className="w-3.5 h-3.5 mr-1.5" /> Digital Event
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </CardHeader>

            <CardContent className="p-4 space-y-4 overflow-y-auto custom-scrollbar flex-1 pb-6">

              {allocationType === 'vendor' && (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                      <BookmarkCheck className="w-3.5 h-3.5 text-indigo-500" /> Fulfill Open Pre-Order (Optional)
                    </Label>
                    <Select value={selectedBooking} onValueChange={setSelectedBooking}>
                      <SelectTrigger className="h-10 text-sm bg-indigo-50/50 border-indigo-100 text-indigo-900 focus:ring-indigo-500">
                        <SelectValue placeholder="Select booking to deduct from..." />
                      </SelectTrigger>
                      <SelectContent className="border-indigo-100 max-h-[300px]">
                        <SelectItem value="none" className="text-zinc-500 italic">Direct Ad-hoc Issue (No Booking)</SelectItem>
                        {bookings.map(b => (
                          <SelectItem key={b.id} value={b.id}>
                            <span className="font-mono text-indigo-600 font-bold mr-2">{b.booking_ref}</span>
                            <span className="font-semibold text-zinc-800">Rem: {b.requested_quantity - b.fulfilled_quantity}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* SEARCHABLE DISTRIBUTOR COMBOBOX */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                        Distributor
                      </Label>
                      <button
                        type="button"
                        onClick={() => setIsNewDistModalOpen(true)}
                        disabled={selectedBooking !== 'none'}
                        className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 uppercase tracking-wider disabled:opacity-40"
                      >
                        <PlusCircle className="w-3 h-3" /> Add New
                      </button>
                    </div>

                    <Popover open={isDistPopoverOpen} onOpenChange={setIsDistPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={selectedBooking !== 'none'}
                          className={`w-full h-10 justify-between text-sm font-medium bg-zinc-50 border-zinc-200 px-3 ${
                            selectedBooking !== 'none' ? 'opacity-70 cursor-not-allowed' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Store className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            {selectedDistributor ? (
                              <span className="text-zinc-900 truncate">{selectedDistributor.distributor_name}</span>
                            ) : (
                              <span className="text-zinc-400 font-normal">Search &amp; select partner...</span>
                            )}
                          </span>
                          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                        </Button>
                      </PopoverTrigger>

                      <PopoverContent align="start" className="w-[340px] p-2 bg-white border-zinc-200 shadow-xl rounded-xl z-50">
                        <div className="space-y-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                            <Input
                              autoFocus
                              placeholder="Type name, phone, area..."
                              value={distSearchQuery}
                              onChange={(e) => setDistSearchQuery(e.target.value)}
                              className="h-8 pl-8 pr-7 text-xs bg-zinc-50 border-zinc-200"
                            />
                            {distSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setDistSearchQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setIsDistPopoverOpen(false)
                              setNewDistData(prev => ({ ...prev, distributor_name: distSearchQuery.trim() }))
                              setIsNewDistModalOpen(true)
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            {distSearchQuery.trim()
                              ? `Add "${distSearchQuery.trim()}" as New Distributor`
                              : 'Add New Distributor'}
                          </button>

                          <div className="max-h-60 overflow-y-auto divide-y divide-zinc-100 custom-scrollbar">
                            {isSearchingDist ? (
                              <div className="py-6 flex justify-center">
                                <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
                              </div>
                            ) : distributors.length === 0 ? (
                              <div className="py-6 text-center text-xs text-zinc-400">
                                No matching distributors found.
                              </div>
                            ) : (
                              distributors.map((d) => {
                                const isSelected = distributorId === d.id
                                return (
                                  <button
                                    key={d.id}
                                    type="button"
                                    onClick={() => {
                                      setDistributorId(d.id)
                                      setSelectedDistributor(d)
                                      setIsDistPopoverOpen(false)
                                      const openBooking = bookings.find(b => b.distributor_id === d.id)
                                      if (openBooking) {
                                        setSelectedBooking(openBooking.id)
                                        toast.info('Open Booking Found!', {
                                          description: `Auto-linked to pre-order ${openBooking.booking_ref}.`,
                                        })
                                      }
                                    }}
                                    className={`w-full text-left px-2.5 py-2 rounded-lg hover:bg-zinc-50 transition-colors flex flex-col gap-0.5 ${
                                      isSelected ? 'bg-indigo-50/70' : ''
                                    }`}
                                  >
                                    <span className="text-xs font-semibold text-zinc-900 truncate">
                                      {d.distributor_name}
                                    </span>
                                    <span className="text-[10px] text-zinc-500 truncate">
                                      {[d.phone, d.area_location, d.contact_person].filter(Boolean).join(' • ') || 'No contact info'}
                                    </span>
                                  </button>
                                )
                              })
                            )}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              )}

              {allocationType === 'event' && (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                  <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-lg flex items-start gap-2.5">
                    <QrCodeIcon className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
                    <p className="text-[11px] font-medium text-indigo-800 leading-snug">
                      <strong className="block text-xs font-semibold text-indigo-900 mb-0.5">Digital Event Pool</strong>
                      These bypass physical delivery. They are instantly live for customers to claim via public QR code.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Event Name</Label>
                    <Input
                      placeholder="e.g. Navratri Carnival 2026"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      className="h-10 text-sm font-semibold border-zinc-200 bg-white"
                      required
                    />
                  </div>
                </div>
              )}

              {/* PRIMARY: Unified Incentive Member (Staff + Migrated Intro Agents) */}
              {/* PRIMARY: Unified Incentive Member (Staff + Migrated Intro Agents) */}
              {allocationType === 'vendor' && (
                <div className="space-y-1.5 pt-2 border-t border-zinc-100">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" /> Incentive Member (Exec / Agent)
                    </Label>
                    {incentiveProfileId !== 'none' && (
                      <button
                        type="button"
                        onClick={() => setIncentiveProfileId('none')}
                        className="text-[10px] font-semibold text-zinc-400 hover:text-red-600 uppercase tracking-wider"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <Popover
                    open={isExecPopoverOpen}
                    onOpenChange={(open) => {
                      setIsExecPopoverOpen(open)
                      if (!open) setExecSearchQuery('')
                    }}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full h-10 justify-between text-sm font-medium bg-white border-indigo-200 px-3 hover:bg-indigo-50/30"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          {selectedExecutive ? (
                            <span className="text-zinc-900 truncate">
                              {selectedExecutive.profiles?.full_name || selectedExecutive.full_name || 'Unknown'}
                              <span className="text-[10px] text-zinc-400 uppercase ml-1.5">
                                ({selectedExecutive.member_type === 'intro_agent'
                                  ? 'Agent'
                                  : selectedExecutive.current_level?.replace('level_', 'L').replace('_', ' ')})
                              </span>
                            </span>
                          ) : (
                            <span className="text-zinc-400 font-normal">Search &amp; assign member...</span>
                          )}
                        </span>
                        <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                      </Button>
                    </PopoverTrigger>

                    <PopoverContent align="start" className="w-[340px] p-2 bg-white border-indigo-200 shadow-xl rounded-xl z-50">
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                          <Input
                            autoFocus
                            placeholder="Search name, phone, agent..."
                            value={execSearchQuery}
                            onChange={(e) => setExecSearchQuery(e.target.value)}
                            className="h-8 pl-8 pr-7 text-xs bg-zinc-50 border-zinc-200"
                          />
                          {execSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setExecSearchQuery('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-zinc-100 custom-scrollbar">
                          <button
                            type="button"
                            onClick={() => {
                              setIncentiveProfileId('none')
                              setIsExecPopoverOpen(false)
                            }}
                            className={`w-full text-left px-2.5 py-2 rounded-lg text-xs italic text-zinc-500 hover:bg-zinc-50 transition-colors ${
                              incentiveProfileId === 'none' ? 'bg-zinc-100 font-semibold' : ''
                            }`}
                          >
                            No Incentive Member
                          </button>

                          {filteredExecutives.length === 0 ? (
                            <div className="py-6 text-center text-xs text-zinc-400">
                              No matching members found.
                            </div>
                          ) : (
                            filteredExecutives.map((se) => {
                              const displayName = se.profiles?.full_name || se.full_name || 'Unknown'
                              const isExternal = se.member_type === 'intro_agent'
                              const isSelected = incentiveProfileId === se.id
                              return (
                                <button
                                  key={se.id}
                                  type="button"
                                  onClick={() => {
                                    setIncentiveProfileId(se.id)
                                    setIsExecPopoverOpen(false)
                                  }}
                                  className={`w-full text-left px-2.5 py-2 rounded-lg hover:bg-indigo-50/50 transition-colors flex items-center justify-between gap-2 ${
                                    isSelected ? 'bg-indigo-50' : ''
                                  }`}
                                >
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-xs font-semibold text-zinc-900 truncate">
                                      {displayName}
                                    </span>
                                    <span className="text-[10px] text-zinc-500 truncate">
                                      {isExternal
                                        ? se.phone || 'External Intro Agent'
                                        : se.profiles?.role || 'Staff'}
                                    </span>
                                  </div>
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] px-1.5 py-0 shrink-0 uppercase ${
                                      isExternal
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    }`}
                                  >
                                    {isExternal
                                      ? 'Agent'
                                      : se.current_level?.replace('level_', 'L').replace('_', ' ')}
                                  </Badge>
                                </button>
                              )
                            })
                          )}
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              {/* COLLAPSED BACKUP: Legacy Intro Agent / Reference */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowLegacyRef(prev => !prev)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-zinc-50 hover:bg-zinc-100 border border-dashed border-zinc-200 text-[10px] font-semibold text-zinc-400 hover:text-zinc-600 uppercase tracking-wider transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3 h-3" />
                    Legacy Intro Agent (Backup)
                    {referencePersonId !== 'none' && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                        Selected
                      </Badge>
                    )}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showLegacyRef ? 'rotate-180' : ''}`} />
                </button>

                {showLegacyRef && (
                  <div className="mt-2 space-y-1.5 pl-1 animate-in fade-in slide-in-from-top-1">
                    <Select value={referencePersonId} onValueChange={setReferencePersonId}>
                      <SelectTrigger className="h-9 text-xs bg-zinc-50/70 border-zinc-200 focus:ring-emerald-500">
                        <SelectValue placeholder="Select legacy reference person..." />
                      </SelectTrigger>
                      <SelectContent className="border-zinc-200 max-h-[300px]">
                        <SelectItem value="none" className="text-zinc-500 italic">No Legacy Reference Agent</SelectItem>
                        {referencePersons.map(rp => (
                          <SelectItem key={rp.id} value={rp.id}>
                            {rp.name} {rp.linked_distributor_id ? `(${rp.linked_distributor?.distributor_name})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-3 border-t border-zinc-100">
                <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Source Batch</Label>
                <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                  <SelectTrigger className="h-10 text-sm bg-zinc-50 border-zinc-200"><SelectValue placeholder="Choose batch from stock..." /></SelectTrigger>
                  <SelectContent className="border-zinc-200 max-h-[300px]">
                    {batches.length === 0 && <SelectItem value="none" disabled>Insufficient inventory across all batches</SelectItem>}
                    {batches.map(batch => (
                      <SelectItem key={batch.id} value={batch.id} className="text-sm font-medium py-2">
                        <div className="flex justify-between items-center w-full min-w-[300px]">
                          <span className="flex items-center gap-2 font-semibold text-zinc-800">
                            <Package className="w-3.5 h-3.5 text-indigo-500" />
                            {batch.batch_no} {batch.prefix && <span className="text-indigo-400">({batch.prefix})</span>}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                              {batch.available_stock} Avail.
                            </span>
                          </div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3 pt-3 border-t border-zinc-100">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <ListOrdered className="w-3.5 h-3.5" /> Issue Quantity
                  </Label>
                  {isLoadingVouchers && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />}
                </div>

                <div className="relative">
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="number"
                    min="1"
                    max={availableVouchers.length || 1}
                    placeholder={selectedBatch ? `Max: ${availableVouchers.length}` : "Select batch first"}
                    value={quantity}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    className="h-10 pl-9 text-sm font-semibold bg-white border-zinc-200 focus-visible:ring-indigo-500"
                    disabled={!selectedBatch || isLoadingVouchers}
                  />
                </div>

                <div className="bg-zinc-50 p-3 rounded border border-zinc-200">
                  <div className="flex items-center justify-between mb-2">
                    <Label className="text-[9px] font-semibold text-zinc-500 uppercase tracking-wider">Generated Sequence</Label>

                    <div className="flex items-center bg-zinc-200/50 p-0.5 rounded border border-zinc-200">
                      <button
                        className={`text-[9px] font-semibold px-2 py-0.5 rounded-sm uppercase tracking-wider transition-all ${sequenceMode === 'auto' ? 'bg-white text-indigo-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
                        onClick={() => { setSequenceMode('auto'); setCustomStart(''); setCustomEnd('') }}
                      >
                        Auto
                      </button>
                      <button
                        className={`text-[9px] font-semibold px-2 py-0.5 rounded-sm uppercase tracking-wider transition-all ${sequenceMode === 'custom' ? 'bg-white text-indigo-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-700'}`}
                        onClick={() => { setSequenceMode('custom'); setCustomStart(startCode !== '---' ? startCode : ''); setCustomEnd(endCode !== '---' ? endCode : '') }}
                        disabled={!selectedBatch || availableVouchers.length === 0}
                      >
                        Custom Range
                      </button>
                    </div>
                  </div>

                  {sequenceMode === 'auto' ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-9 bg-white border border-zinc-200 rounded flex items-center justify-center font-mono text-xs font-medium text-zinc-800 shadow-sm">
                        {startCode}
                      </div>
                      <span className="text-zinc-400 text-xs font-medium">to</span>
                      <div className="flex-1 h-9 bg-white border border-zinc-200 rounded flex items-center justify-center font-mono text-xs font-medium text-zinc-800 shadow-sm">
                        {endCode}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Start Code"
                        value={customStart}
                        onChange={(e) => handleCustomStartChange(e.target.value)}
                        className={`flex-1 h-9 font-mono text-xs font-medium shadow-sm uppercase ${sequenceError && !isValidQuantity ? 'border-red-300 bg-red-50 text-red-900 focus-visible:ring-red-400' : 'bg-white border-indigo-200 focus-visible:ring-indigo-500'}`}
                      />
                      <span className="text-zinc-400 text-xs font-medium">to</span>
                      <Input
                        placeholder="End Code"
                        value={customEnd}
                        onChange={(e) => handleCustomEndChange(e.target.value)}
                        className={`flex-1 h-9 font-mono text-xs font-medium shadow-sm uppercase ${sequenceError && !isValidQuantity ? 'border-red-300 bg-red-50 text-red-900 focus-visible:ring-red-400' : 'bg-white border-indigo-200 focus-visible:ring-indigo-500'}`}
                      />
                    </div>
                  )}

                  {sequenceError && sequenceMode === 'custom' && (
                    <p className="text-[10px] text-red-500 font-semibold uppercase tracking-wider mt-2">{sequenceError}</p>
                  )}
                </div>
              </div>

              <div className={`grid grid-cols-1 gap-4 pt-3 border-t border-zinc-100 ${allocationType === 'vendor' ? 'sm:grid-cols-2' : ''}`}>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5" /> Validity
                  </Label>
                  <Select value={validityMonths} onValueChange={setValidityMonths}>
                    <SelectTrigger className="h-10 text-sm bg-zinc-50 border-zinc-200"><SelectValue /></SelectTrigger>
                    <SelectContent className="border-zinc-200">
                      <SelectItem value="1">1 Month</SelectItem>
                      <SelectItem value="2">2 Months</SelectItem>
                      <SelectItem value="3">3 Months</SelectItem>
                      <SelectItem value="6">6 Months</SelectItem>
                      <SelectItem value="custom">Custom Date...</SelectItem>
                    </SelectContent>
                  </Select>
                  {validityMonths === 'custom' && (
                    <Input type="date" value={customExpiry} onChange={e => setCustomExpiry(e.target.value)} className="h-10 mt-2 bg-white border-zinc-200 text-sm font-mono" />
                  )}
                </div>

                {allocationType === 'vendor' && (
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" /> Handover Fee</span>
                    </Label>
                    <Input
                      type="number" placeholder="Total (₹)"
                      value={totalFee} onChange={e => setTotalFee(e.target.value)}
                      className="h-10 text-sm font-semibold text-zinc-900 bg-white border-zinc-200"
                    />
                  </div>
                )}
              </div>

              {allocationType === 'vendor' && (
                <div className="space-y-1.5 pt-3 border-t border-zinc-100">
                  <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Payment Mode</Label>
                  <Select value={paymentMode} onValueChange={(val: any) => setPaymentMode(val)}>
                    <SelectTrigger className="h-10 text-sm font-semibold bg-white border-zinc-200">
                      <SelectValue placeholder="Select Payment State" />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-200">
                      <SelectItem value="Pending">Pending Payment</SelectItem>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Cash (Received)">Cash (Received)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {allocationType === 'vendor' && (
                <div className="space-y-1.5 pt-3 border-t border-zinc-100">
                  <Label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5" /> Delivery Agent / Courier
                  </Label>
                  <Select value={deliveryAgent} onValueChange={setDeliveryAgent}>
                    <SelectTrigger className="h-10 text-sm bg-white border-zinc-200">
                      <SelectValue placeholder="Assign delivery personnel (Optional)" />
                    </SelectTrigger>
                    <SelectContent className="border-zinc-200 max-h-[300px]">
                      <SelectItem value="none" className="text-zinc-500 italic">Self Pickup / No Agent</SelectItem>
                      {agents.map(a => (
                        <SelectItem key={a.id} value={a.name}>
                          <div className="flex items-center gap-2 font-medium text-zinc-900">
                            <User className="w-3.5 h-3.5 text-zinc-400" />
                            {a.name} <span className="text-[10px] text-zinc-400 font-normal">{a.agency_details ? `(${a.agency_details})` : ''}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5 pt-3 border-t border-zinc-100 flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-[11px] font-semibold text-zinc-700 uppercase tracking-wider flex items-center gap-1.5 cursor-pointer" htmlFor="birthday-toggle">
                    <Gift className="w-4 h-4 text-pink-500" /> Birthday Month Rule
                  </Label>
                  <p className="text-[10px] text-zinc-500 leading-tight pr-4">
                    If enabled, these vouchers can ONLY be redeemed during the customer&apos;s registered birth month.
                  </p>
                </div>
                <input
                  id="birthday-toggle"
                  type="checkbox"
                  className="w-5 h-5 rounded border-zinc-300 text-pink-600 focus:ring-pink-500 cursor-pointer shrink-0"
                  checked={isBirthdayRedemption}
                  onChange={(e) => setIsBirthdayRedemption(e.target.checked)}
                />
              </div>

            </CardContent>

            <div className="p-4 border-t border-zinc-100 bg-white shrink-0">
              <Button
                className={`w-full h-11 font-semibold uppercase tracking-wider text-xs shadow-sm text-white transition-all shrink-0 ${allocationType === 'vendor' ? 'bg-zinc-900 hover:bg-zinc-800' : 'bg-indigo-600 hover:bg-indigo-700'}`}
                onClick={handleProcessAllocation}
                disabled={isSubmitting || !isValidQuantity}
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : (allocationType === 'vendor' ? <FileText className="w-4 h-4 mr-2" /> : <QrCodeIcon className="w-4 h-4 mr-2" />)}
                {allocationType === 'vendor' ? 'Generate Delivery Challan' : 'Push to Live QR Pool'}
              </Button>
            </div>
          </Card>

          {/* ============================================== */}
          {/* RIGHT: RECORDS TRACKER                         */}
          {/* ============================================== */}
          <Card className="lg:col-span-7 xl:col-span-8 border-zinc-200/60 shadow-sm bg-white overflow-hidden flex flex-col min-h-[500px] lg:h-[calc(100vh-5rem)]">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full flex-1 flex flex-col overflow-hidden">
              <CardHeader className="bg-white border-b border-zinc-200 p-0 px-4 shrink-0">
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 py-3">

                  <TabsList className="bg-transparent border-none p-0 h-auto gap-4 flex justify-start overflow-x-auto hide-scrollbar shrink-0 w-full xl:w-auto">
                    <TabsTrigger value="pending" className="data-[state=active]:border-b-2 data-[state=active]:border-red-500 rounded-none px-1 py-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-400 data-[state=active]:text-red-700 shadow-none transition-all whitespace-nowrap">
                      Pending ({challans.filter(c => c.payment_mode === 'Pending' && !c.event_name).length})
                    </TabsTrigger>
                    <TabsTrigger value="cash" className="data-[state=active]:border-b-2 data-[state=active]:border-amber-500 rounded-none px-1 py-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-400 data-[state=active]:text-amber-700 shadow-none transition-all whitespace-nowrap">
                      Cash ({challans.filter(c => c.payment_mode === 'Cash' && !c.event_name).length})
                    </TabsTrigger>
                    <TabsTrigger value="received" className="data-[state=active]:border-b-2 data-[state=active]:border-emerald-500 rounded-none px-1 py-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-400 data-[state=active]:text-emerald-700 shadow-none transition-all whitespace-nowrap">
                      Received ({challans.filter(c => c.payment_mode === 'Cash (Received)' && !c.event_name).length})
                    </TabsTrigger>
                    <TabsTrigger value="events" className="data-[state=active]:border-b-2 data-[state=active]:border-indigo-500 rounded-none px-1 py-1.5 text-[11px] font-bold uppercase tracking-widest text-zinc-400 data-[state=active]:text-indigo-700 shadow-none transition-all whitespace-nowrap">
                      Events ({challans.filter(c => c.event_name != null).length})
                    </TabsTrigger>
                  </TabsList>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 overflow-x-auto hide-scrollbar pb-1 xl:pb-0 shrink-0 w-full xl:w-auto">

                    <div className="relative flex items-center bg-white border border-zinc-200 rounded-md shadow-sm h-9 w-full sm:w-[180px] shrink-0 focus-within:ring-1 focus-within:ring-indigo-500 transition-all">
                      <Search className="w-3.5 h-3.5 text-zinc-400 ml-2.5 shrink-0" />
                      <input
                        type="text"
                        placeholder="Search entity / exec..."
                        value={searchEntity}
                        onChange={(e) => setSearchEntity(e.target.value)}
                        className="h-full w-full text-[11px] font-medium border-none shadow-none focus:ring-0 px-2 bg-transparent text-zinc-700 outline-none placeholder:text-zinc-400"
                      />
                      {searchEntity && (
                        <button
                          onClick={() => setSearchEntity('')}
                          className="h-full px-2 flex items-center justify-center hover:text-red-600 transition-colors text-zinc-400 shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center bg-white border border-zinc-200 rounded-md shadow-sm h-9 shrink-0 focus-within:ring-1 focus-within:ring-indigo-500 transition-all">
                      <div className="flex items-center justify-center px-2.5 border-r border-zinc-200 h-full bg-zinc-50 rounded-l-md">
                        <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                      </div>

                      <div className="flex items-center h-full">
                        <input
                          type="date"
                          value={dateFrom}
                          onChange={(e) => setDateFrom(e.target.value)}
                          className="h-full w-[110px] text-[11px] font-medium border-none shadow-none focus:ring-0 px-2 bg-transparent text-zinc-700 outline-none cursor-pointer uppercase tracking-wider [color-scheme:light] [&::-webkit-calendar-picker-indicator]:opacity-40"
                        />
                        <div className="h-3 w-px bg-zinc-200 shrink-0" />
                        <input
                          type="date"
                          value={dateTo}
                          onChange={(e) => setDateTo(e.target.value)}
                          className="h-full w-[110px] text-[11px] font-medium border-none shadow-none focus:ring-0 px-2 bg-transparent text-zinc-700 outline-none cursor-pointer uppercase tracking-wider [color-scheme:light] [&::-webkit-calendar-picker-indicator]:opacity-40"
                        />
                      </div>

                      {(dateFrom || dateTo) && (
                        <button
                          onClick={() => { setDateFrom(''); setDateTo('') }}
                          className="h-full px-2.5 flex items-center justify-center border-l border-zinc-200 hover:bg-red-50 hover:text-red-600 transition-colors text-zinc-400 shrink-0 rounded-r-md"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <Button variant="outline" size="sm" onClick={exportToCSV} className="h-9 px-3 text-[11px] font-semibold tracking-wide shadow-sm border-zinc-200 text-zinc-600 hover:text-zinc-900 bg-white hover:bg-zinc-50 shrink-0">
                      <Download className="w-3.5 h-3.5 mr-1.5" /> CSV
                    </Button>
                    <Button disabled={isPreparingPrint} variant="outline" size="sm" onClick={handlePrepareAndPrint} className="h-9 px-3 text-[11px] font-semibold tracking-wide shadow-sm border-zinc-200 text-zinc-600 hover:text-zinc-900 bg-white hover:bg-zinc-50 shrink-0">
                      {isPreparingPrint ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Printer className="w-3.5 h-3.5 mr-1.5" />} PDF
                    </Button>

                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0 flex-1 overflow-hidden relative">

                {['pending', 'cash', 'received', 'events'].map(tab => (
                  <TabsContent key={tab} value={tab} className="m-0 h-full absolute inset-0 overflow-y-auto custom-scrollbar">
                    <div ref={activeTab === tab ? tablePrintRef : null} className="w-full">
                      <div className="hidden print:block p-8 pb-4">
                        <h2 className="text-xl font-bold text-zinc-900 uppercase">Distribution Records - {tab}</h2>
                        <p className="text-sm text-zinc-500">Printed on {format(new Date(), 'dd MMM yyyy')}</p>
                      </div>
                      <Table>
                        <TableHeader className="bg-zinc-50/80 sticky top-0 backdrop-blur-sm z-10 border-b border-zinc-200">
                          <TableRow className="hover:bg-transparent border-none">
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 px-4 md:px-6 whitespace-nowrap">Date</TableHead>
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 whitespace-nowrap">Entity / Name</TableHead>
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 text-center whitespace-nowrap">Qty</TableHead>
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 text-center whitespace-nowrap">Delivery</TableHead>
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 text-center whitespace-nowrap">Payment Mode</TableHead>
                            <TableHead className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 h-10 text-right pr-4 md:pr-6 whitespace-nowrap print:hidden">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredChallans.map(c => (
                            <TableRow key={c.id} className="hover:bg-zinc-50/50 transition-colors border-b border-zinc-100">
                              <TableCell className="text-xs font-medium text-zinc-600 px-4 md:px-6 py-4 whitespace-nowrap">{format(new Date(c.created_at), 'dd MMM yy')}</TableCell>
                              <TableCell className="py-4 min-w-[150px]">
                                {c.event_name ? (
                                  <span className="font-semibold text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md inline-flex items-center gap-1.5">
                                    Event: {c.event_name}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-xs text-zinc-900 block">{c.voucher_distributors?.distributor_name}</span>
                                )}
                                {c.is_birthday_redemption && <span className="text-[9px] font-semibold text-pink-600 uppercase tracking-wider block mt-1">Birthday Rule</span>}
                                {getSalesExecName(c) && (
                                  <span className="text-[10px] font-semibold text-indigo-600 block mt-0.5">
                                    Exec: {getSalesExecName(c)}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-center font-bold text-xs py-4">{c.quantity}</TableCell>

                              <TableCell className="text-center py-4 whitespace-nowrap print:hidden">
                                {c.event_name ? (
                                  <span className="text-xs text-zinc-400 italic">Digital</span>
                                ) : (
                                  <Select value={c.delivery_status} onValueChange={(val) => handleUpdateDeliveryStatus(c.id, val)}>
                                    <SelectTrigger className={`h-8 text-[10px] font-bold uppercase tracking-widest ${c.delivery_status === 'delivered' ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-amber-200 text-amber-700 bg-amber-50'}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="pending">Pending</SelectItem>
                                      <SelectItem value="delivered">Delivered</SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                              </TableCell>
                              <TableCell className="text-center text-[10px] font-bold uppercase tracking-widest hidden print:table-cell">{c.delivery_status}</TableCell>

                              <TableCell className="text-center py-4 whitespace-nowrap print:hidden">
                                {c.event_name ? (
                                  <span className="text-xs text-zinc-400 italic">N/A</span>
                                ) : (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-semibold text-xs text-zinc-600">₹{c.total_amount.toLocaleString()}</span>
                                    <Select value={c.payment_mode} onValueChange={(val) => handleUpdatePaymentMode(c.id, val)}>
                                      <SelectTrigger className={`h-8 w-[130px] text-[10px] font-bold uppercase tracking-widest ${
                                        c.payment_mode === 'Pending' ? 'border-red-200 text-red-700 bg-red-50' :
                                          c.payment_mode === 'Cash (Received)' ? 'border-emerald-200 text-emerald-700 bg-emerald-50' :
                                            'border-blue-200 text-blue-700 bg-blue-50'
                                      }`}>
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="Pending">Pending</SelectItem>
                                        <SelectItem value="Cash">Cash</SelectItem>
                                        <SelectItem value="Cash (Received)">Received</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-center text-[10px] font-bold uppercase tracking-widest hidden print:table-cell">{c.payment_mode}</TableCell>

                              <TableCell className="text-right pr-4 md:pr-6 py-4 print:hidden">
                                <Button size="icon" variant="ghost" onClick={() => handleViewChallan(c)} className="h-8 w-8 text-zinc-400 hover:text-indigo-600 hover:bg-indigo-50 border border-zinc-200 bg-white shadow-sm" title="View Details">
                                  <Eye className="w-4 h-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                          {filteredChallans.length === 0 && (
                            <TableRow><TableCell colSpan={6} className="text-center py-20 text-zinc-400 text-xs font-medium italic">No records found for this category.</TableCell></TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>
                ))}
              </CardContent>
            </Tabs>
          </Card>
        </div>
      </main>

      {/* --- ADD DISTRIBUTOR MODAL (FULL SCHEMA) --- */}
      <Dialog open={isNewDistModalOpen} onOpenChange={setIsNewDistModalOpen}>
        <DialogContent className="sm:max-w-[500px] p-0 border-none shadow-2xl rounded-2xl bg-white overflow-hidden top-[54%]">
          <DialogHeader className="bg-zinc-50 p-6 border-b border-zinc-100">
            <DialogTitle className="text-lg font-bold text-zinc-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-indigo-600" /> Add New Distributor
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-zinc-500 mt-1">
              Register a new partner or internal branch for allocations.
            </DialogDescription>
          </DialogHeader>

          <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto custom-scrollbar">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Business Name *</Label>
                <Input
                  placeholder="e.g. Metro Jewelry Hub"
                  className="h-9 text-sm font-semibold border-zinc-200 rounded-lg"
                  value={newDistData.distributor_name}
                  onChange={e => setNewDistData({ ...newDistData, distributor_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Partner Level</Label>
                <Select value={newDistData.partner_level} onValueChange={v => setNewDistData({ ...newDistData, partner_level: v })}>
                  <SelectTrigger className="h-9 text-sm border-zinc-200 rounded-lg bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Standard">Standard</SelectItem>
                    <SelectItem value="Bronze">Bronze</SelectItem>
                    <SelectItem value="Silver">Silver</SelectItem>
                    <SelectItem value="Gold">Gold</SelectItem>
                    <SelectItem value="Platinum">Platinum</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Partner Type</Label>
                <Select value={newDistData.distributor_type} onValueChange={v => setNewDistData({ ...newDistData, distributor_type: v })}>
                  <SelectTrigger className="h-9 text-sm border-zinc-200 rounded-lg bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="external_shop">External Shop</SelectItem>
                    <SelectItem value="internal_branch">Internal Branch</SelectItem>
                    <SelectItem value="corporate_partner">Corporate Partner</SelectItem>
                    <SelectItem value="voucher_printing_press">Printing Press</SelectItem>
                    <SelectItem value="sales_person">Sales Person</SelectItem>
                    <SelectItem value="campaign">Campaign</SelectItem>
                    <SelectItem value="retail_associates">Retail Associates</SelectItem>
                    <SelectItem value="institute_retail">Institute Retail</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Business Category</Label>
                <Input
                  placeholder="e.g. Salon, Jeweler..."
                  className="h-9 text-sm border-zinc-200 rounded-lg"
                  value={newDistData.business_category}
                  onChange={e => setNewDistData({ ...newDistData, business_category: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Contact Person</Label>
                <Input
                  placeholder="Full name"
                  className="h-9 text-sm border-zinc-200 rounded-lg"
                  value={newDistData.contact_person}
                  onChange={e => setNewDistData({ ...newDistData, contact_person: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Phone</Label>
                <Input
                  type="tel"
                  placeholder="+91..."
                  className="h-9 text-sm font-mono border-zinc-200 rounded-lg"
                  value={newDistData.phone}
                  onChange={e => setNewDistData({ ...newDistData, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Area / Location</Label>
                <Input
                  placeholder="e.g. Bandra West"
                  className="h-9 text-sm border-zinc-200 rounded-lg"
                  value={newDistData.area_location}
                  onChange={e => setNewDistData({ ...newDistData, area_location: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Full Address</Label>
                <Input
                  placeholder="Complete Address"
                  className="h-9 text-sm border-zinc-200 rounded-lg"
                  value={newDistData.address}
                  onChange={e => setNewDistData({ ...newDistData, address: e.target.value })}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="bg-zinc-50 p-4 border-t border-zinc-100">
            <Button variant="outline" className="h-10 rounded-xl text-xs font-bold uppercase tracking-widest text-zinc-500 hover:bg-zinc-100" onClick={() => setIsNewDistModalOpen(false)}>Cancel</Button>
            <Button className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-widest" onClick={handleCreateDistributor} disabled={isSubmittingDist}>
              {isSubmittingDist ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />} Save Distributor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- EVENT QR CODE MODAL --- */}
      <Dialog open={!!eventQrData} onOpenChange={(open) => !open && setEventQrData(null)}>
        <DialogContent className="sm:max-w-sm text-center flex flex-col items-center bg-white shadow-2xl rounded-2xl overflow-hidden p-0 border-none">
          <div className="w-full bg-indigo-600 p-6 flex flex-col items-center relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('/noise.png')] opacity-10 mix-blend-overlay"></div>
            <QrCodeIcon className="w-10 h-10 text-white mb-2 relative z-10" />
            <DialogTitle className="text-xl font-bold text-white relative z-10">Event QR Code Ready!</DialogTitle>
            <DialogDescription className="text-indigo-100 mt-1 relative z-10">
              {eventQrData?.count} vouchers allocated to series <strong className="text-white">{eventQrData?.prefix}</strong>.
            </DialogDescription>
          </div>

          <div className="p-6 flex flex-col items-center w-full">
            <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-sm mb-4">
              <QRCode id="event-qr-code" value={eventQrData?.url || ''} size={180} level="Q" />
            </div>

            <div className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-3 mb-6">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1 text-left">Claim URL</p>
              <p className="text-xs font-mono text-indigo-600 text-left truncate select-all">
                {eventQrData?.url}
              </p>
            </div>

            <div className="w-full flex gap-3">
              <Button variant="outline" className="flex-1 border-zinc-200" onClick={() => setEventQrData(null)}>Close</Button>
              <Button className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white shadow-md" onClick={handleDownloadQr}>
                <Download className="w-4 h-4 mr-2" /> Download
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* --- VIEW CHALLAN / GST INVOICE MODAL (EYE ICON) --- */}
      <Dialog open={!!viewChallan} onOpenChange={(open) => !open && setViewChallan(null)}>
        <DialogContent className="sm:max-w-[540px] p-0 overflow-hidden border-none shadow-2xl top-[54%] max-h-[84vh] flex flex-col">
          <DialogHeader className="bg-zinc-50 p-5 border-b border-zinc-200 shrink-0">
            <DialogTitle className="text-base font-bold text-zinc-900 flex items-center justify-between gap-2 pr-6">
              <span className="flex items-center gap-2">
                {docMode === 'gst_invoice' ? (
                  <Receipt className="w-5 h-5 text-emerald-600" />
                ) : (
                  <FileText className="w-5 h-5 text-indigo-600" />
                )}
                {docMode === 'gst_invoice' ? 'GST Tax Invoice' : 'Delivery Challan'}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className={`h-8 px-2.5 text-[10px] font-bold uppercase tracking-wider ${showBillCustomize ? 'bg-zinc-900 text-white border-zinc-900 hover:bg-zinc-800 hover:text-white' : 'bg-white text-zinc-700 border-zinc-200'}`}
                  onClick={() => setShowBillCustomize(prev => !prev)}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 mr-1" /> Customize
                </Button>
                <Button
                  size="sm"
                  className={`h-8 px-3 text-[10px] font-bold uppercase tracking-widest text-white ${docMode === 'gst_invoice' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}
                  onClick={handlePrintChallan}
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                  {docMode === 'gst_invoice' ? 'Print GST Bill' : 'Print Challan'}
                </Button>
              </div>
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-zinc-500 mt-1 flex items-center justify-between">
              <span>Ref: {viewChallan?.id?.slice(0, 8).toUpperCase()}</span>
              {docMode === 'gst_invoice' && (
                <span className="font-mono font-bold text-emerald-700">
                  Total: ₹{gstSummary.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              )}
            </DialogDescription>

            <div className="grid grid-cols-2 gap-1.5 bg-zinc-200/70 p-1 rounded-lg mt-3">
              <button
                type="button"
                onClick={() => setDocMode('challan')}
                className={`py-1.5 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${docMode === 'challan' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'}`}
              >
                <FileText className="w-3.5 h-3.5" /> Delivery Challan
              </button>
              <button
                type="button"
                onClick={() => {
                  setDocMode('gst_invoice')
                  setShowBillCustomize(true)
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-all flex items-center justify-center gap-1.5 ${docMode === 'gst_invoice' ? 'bg-white text-emerald-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'}`}
              >
                <Receipt className="w-3.5 h-3.5" /> GST Invoice Bill
              </button>
            </div>
          </DialogHeader>

          {viewChallan && (
            <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
              {showBillCustomize && (
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3 animate-in fade-in slide-in-from-top-1">
                  <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-700">
                      Bill &amp; GSTIN Customization
                    </span>
                    <span className="text-[10px] text-zinc-400">Applies directly to print</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Company / Seller Name</Label>
                      <Input className="h-8 text-xs bg-white" value={billConfig.sellerName} onChange={e => setBillConfig({ ...billConfig, sellerName: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Seller GSTIN</Label>
                      <Input className="h-8 text-xs font-mono uppercase bg-white" placeholder="27AAAAA0000A1Z5" value={billConfig.sellerGstin} onChange={e => setBillConfig({ ...billConfig, sellerGstin: e.target.value.toUpperCase() })} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Seller Address</Label>
                    <Input className="h-8 text-xs bg-white" value={billConfig.sellerAddress} onChange={e => setBillConfig({ ...billConfig, sellerAddress: e.target.value })} />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-zinc-200/70">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Buyer / Party Name</Label>
                      <Input className="h-8 text-xs bg-white" value={billConfig.buyerName} onChange={e => setBillConfig({ ...billConfig, buyerName: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Buyer GSTIN (Optional)</Label>
                      <Input className="h-8 text-xs font-mono uppercase bg-white" placeholder="Buyer GSTIN..." value={billConfig.buyerGstin} onChange={e => setBillConfig({ ...billConfig, buyerGstin: e.target.value.toUpperCase() })} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Buyer Phone</Label>
                      <Input className="h-8 text-xs bg-white" value={billConfig.buyerPhone} onChange={e => setBillConfig({ ...billConfig, buyerPhone: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase text-zinc-500">Buyer Address</Label>
                      <Input className="h-8 text-xs bg-white" value={billConfig.buyerAddress} onChange={e => setBillConfig({ ...billConfig, buyerAddress: e.target.value })} />
                    </div>
                  </div>

                  {docMode === 'gst_invoice' && (
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200/70">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">Invoice No.</Label>
                          <Input className="h-8 text-xs font-mono bg-white" value={billConfig.docNumber} onChange={e => setBillConfig({ ...billConfig, docNumber: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">Invoice Date</Label>
                          <Input type="date" className="h-8 text-xs font-mono bg-white" value={billConfig.docDate} onChange={e => setBillConfig({ ...billConfig, docDate: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">HSN / SAC</Label>
                          <Input className="h-8 text-xs font-mono bg-white" value={billConfig.hsnSac} onChange={e => setBillConfig({ ...billConfig, hsnSac: e.target.value })} />
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">Amount (₹)</Label>
                          <Input type="number" className="h-8 text-xs font-bold bg-white" value={billConfig.amount} onChange={e => setBillConfig({ ...billConfig, amount: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">GST %</Label>
                          <Input type="number" step="0.5" className="h-8 text-xs font-bold bg-white" value={billConfig.gstRate} onChange={e => setBillConfig({ ...billConfig, gstRate: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">Tax Type</Label>
                          <Select value={billConfig.taxType} onValueChange={(v: any) => setBillConfig({ ...billConfig, taxType: v })}>
                            <SelectTrigger className="h-8 text-[11px] bg-white"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="CGST_SGST">CGST+SGST</SelectItem>
                              <SelectItem value="IGST">IGST</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase text-zinc-500">Pricing</Label>
                          <Select value={billConfig.taxMode} onValueChange={(v: any) => setBillConfig({ ...billConfig, taxMode: v })}>
                            <SelectTrigger className="h-8 text-[11px] bg-white"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="inclusive">Incl. GST</SelectItem>
                              <SelectItem value="exclusive">Excl. GST</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-zinc-500">Item Description</Label>
                        <Input className="h-8 text-xs bg-white" value={billConfig.itemDescription} onChange={e => setBillConfig({ ...billConfig, itemDescription: e.target.value })} />
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-center">
                        <div>
                          <p className="text-[9px] font-bold uppercase text-emerald-700">Taxable</p>
                          <p className="text-xs font-mono font-bold text-zinc-900">₹{gstSummary.taxable.toFixed(2)}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold uppercase text-emerald-700">
                            {billConfig.taxType === 'IGST' ? `IGST (${gstSummary.rate}%)` : `CGST+SGST (${gstSummary.rate}%)`}
                          </p>
                          <p className="text-xs font-mono font-bold text-zinc-900">₹{gstSummary.totalTax.toFixed(2)}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold uppercase text-emerald-700">Grand Total</p>
                          <p className="text-xs font-mono font-black text-emerald-800">₹{gstSummary.grandTotal.toFixed(2)}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {viewChallan.is_birthday_redemption && (
                <div className="bg-pink-50 border border-pink-200 p-3 rounded-lg flex items-center gap-3">
                  <Gift className="w-6 h-6 text-pink-500 shrink-0" />
                  <p className="text-[11px] font-medium text-pink-800 leading-snug">
                    <strong className="block text-xs text-pink-900">Birthday Restricted</strong>
                    These vouchers can only be redeemed during the registered customer&apos;s birth month.
                  </p>
                </div>
              )}

              <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Entity</span>
                <span className="font-semibold text-sm text-zinc-900">{billConfig.buyerName || 'N/A'}</span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> Incentive Member
                </span>
                <span className="font-semibold text-sm text-zinc-900">
                  {getSalesExecName(viewChallan) || 'Unassigned'}
                </span>
              </div>

              {getReferencePersonName(viewChallan) && (
                <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                  <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Legacy Intro Agent
                  </span>
                  <span className="font-semibold text-sm text-zinc-900">
                    {getReferencePersonName(viewChallan)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Quantity</span>
                <span className="font-bold text-sm text-zinc-900">{viewChallan.quantity} Vouchers</span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Expiry Date</span>
                <span className="font-semibold text-sm text-zinc-900">{format(new Date(viewChallan.expiry_date), 'dd MMM yyyy')}</span>
              </div>

              {!viewChallan.event_name && (
                <div className="flex justify-between items-center py-2 border-b border-dashed border-zinc-200">
                  <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> Delivery Agent</span>
                  <span className="font-semibold text-sm text-zinc-900">{viewChallan.delivery_agent || 'Self Pickup'}</span>
                </div>
              )}

              <div className="bg-zinc-50 p-3 rounded border border-zinc-200">
                <Label className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Attached Sequence</Label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-9 bg-white border border-zinc-200 rounded flex items-center justify-center font-mono text-sm font-medium text-zinc-800 shadow-sm">
                    {isLoadingSequence ? <Loader2 className="w-4 h-4 animate-spin text-zinc-400" /> : viewSequence?.start}
                  </div>
                  <span className="text-zinc-400 text-xs font-medium">to</span>
                  <div className="flex-1 h-9 bg-white border border-zinc-200 rounded flex items-center justify-center font-mono text-sm font-medium text-zinc-800 shadow-sm">
                    {isLoadingSequence ? <Loader2 className="w-4 h-4 animate-spin text-zinc-400" /> : viewSequence?.end}
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="bg-zinc-50 p-4 border-t border-zinc-200 shrink-0">
            <Button variant="outline" className="w-full h-10 font-bold uppercase tracking-widest text-[11px]" onClick={() => setViewChallan(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- PRINT TEMPLATES --- */}
      <div className="hidden">
        <div ref={printRef} className="bg-white text-black p-10 font-sans" style={{ width: '210mm', minHeight: '297mm', margin: 0, padding: '40px' }}>
          {viewChallan && (
            <>
              <div className="flex justify-between items-start border-b-2 border-black pb-6 mb-8">
                <div>
                  <h1 className="text-3xl font-black uppercase tracking-widest text-zinc-900">
                    {billConfig.sellerName || companyData?.trade_name || companyData?.legal_name || "COMPANY NAME"}
                  </h1>
                  <p className="text-sm font-medium text-zinc-600 mt-1 max-w-sm">
                    {billConfig.sellerAddress || "Head Office / Central Dispatch"}
                  </p>
                  <p className="text-sm font-bold text-zinc-700 mt-1">
                    GSTIN: {billConfig.sellerGstin || "NOT PROVIDED"}
                  </p>
                </div>
                <div className="text-right">
                  <h2 className="text-2xl font-bold uppercase tracking-widest text-zinc-500 mb-2">
                    {docMode === 'gst_invoice' ? 'Tax Invoice' : 'Delivery Challan'}
                  </h2>
                  <p className="text-sm font-bold">
                    <span className="text-zinc-500 mr-2">{docMode === 'gst_invoice' ? 'INVOICE NO:' : 'CHALLAN NO:'}</span>
                    {docMode === 'gst_invoice' ? billConfig.docNumber : viewChallan.id.slice(0, 8).toUpperCase()}
                  </p>
                  <p className="text-sm font-bold">
                    <span className="text-zinc-500 mr-2">DATE:</span>
                    {billConfig.docDate ? format(new Date(billConfig.docDate), 'dd MMM yyyy') : format(new Date(viewChallan.created_at), 'dd MMM yyyy')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-12 mb-10">
                <div>
                  <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-2 border-b border-zinc-200 pb-1">
                    {docMode === 'gst_invoice' ? 'Billed To' : 'Issued To'}
                  </h3>
                  <p className="text-lg font-bold text-zinc-900">{billConfig.buyerName}</p>
                  {billConfig.buyerContact && <p className="text-sm font-medium text-zinc-600 mt-1">{billConfig.buyerContact}</p>}
                  {billConfig.buyerPhone && <p className="text-sm font-medium text-zinc-600">{billConfig.buyerPhone}</p>}
                  {billConfig.buyerAddress && <p className="text-sm font-medium text-zinc-600">{billConfig.buyerAddress}</p>}
                  {billConfig.buyerGstin && (
                    <p className="text-xs font-bold text-zinc-800 mt-1">Buyer GSTIN: {billConfig.buyerGstin}</p>
                  )}
                  {getSalesExecName(viewChallan) && (
                    <p className="text-xs font-bold text-zinc-700 mt-2">
                      Executive / Agent: {getSalesExecName(viewChallan)}
                    </p>
                  )}
                </div>
                <div>
                  <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-2 border-b border-zinc-200 pb-1">Delivery Info</h3>
                  {viewChallan.event_name ? (
                    <p className="text-sm font-bold text-zinc-600 mt-1">Digital QR Distribution</p>
                  ) : (
                    <>
                      <p className="text-lg font-bold text-zinc-900">{viewChallan.delivery_agent || "Self Pickup"}</p>
                      <p className="text-sm font-medium text-zinc-600 mt-1">Status: {viewChallan.delivery_status.toUpperCase()}</p>
                    </>
                  )}
                </div>
              </div>

              <div className="mb-10">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-y-2 border-black">
                      <th className="py-3 px-2 text-left text-xs font-bold uppercase tracking-widest text-zinc-500 w-12">Sr</th>
                      <th className="py-3 px-2 text-left text-xs font-bold uppercase tracking-widest text-zinc-500">Description</th>
                      {docMode === 'gst_invoice' && (
                        <th className="py-3 px-2 text-center text-xs font-bold uppercase tracking-widest text-zinc-500">HSN/SAC</th>
                      )}
                      <th className="py-3 px-2 text-center text-xs font-bold uppercase tracking-widest text-zinc-500">Qty</th>
                      <th className="py-3 px-2 text-right text-xs font-bold uppercase tracking-widest text-zinc-500">
                        {docMode === 'gst_invoice' ? 'Taxable Value' : 'Handling Fee'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-zinc-200">
                      <td className="py-4 px-2 font-bold text-zinc-900">01</td>
                      <td className="py-4 px-2">
                        <p className="font-bold text-zinc-900 text-base">{billConfig.itemDescription}</p>
                        <p className="text-xs text-zinc-600 mt-1 font-mono">Sequence: {viewSequence?.start} to {viewSequence?.end}</p>
                        <p className="text-xs text-zinc-600 mt-1">Valid Until: {format(new Date(viewChallan.expiry_date), 'dd MMM yyyy')}</p>
                        {viewChallan.is_birthday_redemption && (
                          <p className="text-xs font-bold text-pink-600 uppercase tracking-widest mt-2 border border-pink-200 bg-pink-50 inline-block px-2 py-1 rounded">
                            Restricted: Birthday Month Redemption Only
                          </p>
                        )}
                      </td>
                      {docMode === 'gst_invoice' && (
                        <td className="py-4 px-2 text-center font-mono text-sm text-zinc-700">{billConfig.hsnSac || '-'}</td>
                      )}
                      <td className="py-4 px-2 text-center font-black text-lg text-zinc-900">{viewChallan.quantity}</td>
                      <td className="py-4 px-2 text-right font-bold text-base text-zinc-900">
                        ₹{docMode === 'gst_invoice'
                          ? gstSummary.taxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : (parseFloat(billConfig.amount) || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-start mb-20">
                <div className="w-3/5 pr-10">
                  <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-2">Terms &amp; Conditions</h3>
                  <p className="text-[10px] text-zinc-500 text-justify leading-relaxed">
                    1. The goods/vouchers listed above are securely handed over to the distributor/agent.<br />
                    2. The distributor agrees to safely handle and distribute these sequence-tracked vouchers.<br />
                    3. Loss or theft of physical booklets must be immediately reported to HQ to void the sequence.<br />
                    {docMode === 'gst_invoice'
                      ? '4. Subject to local jurisdiction. E.&O.E.'
                      : '4. This challan is for internal stock movement tracking and is not a tax invoice for goods sold.'}
                  </p>
                </div>
                <div className="w-2/5 space-y-1.5">
                  {docMode === 'gst_invoice' ? (
                    <>
                      <div className="flex justify-between text-xs text-zinc-700">
                        <span>Taxable Amount:</span>
                        <span className="font-mono font-bold">₹{gstSummary.taxable.toFixed(2)}</span>
                      </div>
                      {billConfig.taxType === 'CGST_SGST' ? (
                        <>
                          <div className="flex justify-between text-xs text-zinc-700">
                            <span>CGST ({(gstSummary.rate / 2).toFixed(1)}%):</span>
                            <span className="font-mono font-bold">₹{gstSummary.cgst.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-xs text-zinc-700">
                            <span>SGST ({(gstSummary.rate / 2).toFixed(1)}%):</span>
                            <span className="font-mono font-bold">₹{gstSummary.sgst.toFixed(2)}</span>
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between text-xs text-zinc-700">
                          <span>IGST ({gstSummary.rate}%):</span>
                          <span className="font-mono font-bold">₹{gstSummary.igst.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center py-2 border-y-2 border-black mt-2">
                        <span className="font-bold text-zinc-700 uppercase tracking-widest text-xs">Grand Total:</span>
                        <span className="font-black text-xl text-zinc-900">
                          ₹{gstSummary.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between items-center py-2 border-b-2 border-black">
                      <span className="font-bold text-zinc-600 uppercase tracking-widest text-xs">Total Due:</span>
                      <span className="font-black text-2xl text-zinc-900">₹{(parseFloat(billConfig.amount) || 0).toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center py-1 text-xs">
                    <span className="font-bold text-zinc-500 uppercase tracking-widest">Payment Mode:</span>
                    <span className="font-bold text-zinc-900 uppercase">{viewChallan.payment_mode}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-8 mt-auto pt-16 border-t border-zinc-200">
                <div className="text-center">
                  <div className="h-14 border-b border-zinc-300 mb-2"></div>
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Authorised Signatory</p>
                  <p className="text-[10px] text-zinc-400 mt-1">{billConfig.sellerName}</p>
                </div>
                <div className="text-center">
                  <div className="h-14 border-b border-zinc-300 mb-2"></div>
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Agent Signature</p>
                  <p className="text-[10px] text-zinc-400 mt-1">{viewChallan.event_name ? 'Digital Distribution' : (viewChallan.delivery_agent || 'N/A')}</p>
                </div>
                <div className="text-center">
                  <div className="h-14 border-b border-zinc-300 mb-2"></div>
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">Receiver Signature</p>
                  <p className="text-[10px] text-zinc-400 mt-1">Distributor Stamp / Sign</p>
                </div>
              </div>
            </>
          )}
        </div>

        <div ref={tablePrintRef} className="bg-white text-black p-8 font-sans" style={{ width: '297mm', minHeight: '210mm', margin: 0, padding: '40px' }}>
          <div className="flex justify-between items-end border-b-2 border-black pb-4 mb-6">
            <div>
              <h1 className="text-2xl font-black uppercase tracking-widest text-zinc-900">{companyData?.trade_name || companyData?.legal_name || "COMPANY NAME"}</h1>
              <h2 className="text-lg font-bold text-zinc-600 mt-1 uppercase">Distribution Report - {activeTab}</h2>
            </div>
            <div className="text-right text-xs font-semibold text-zinc-500 space-y-1">
              <p>Date Range: <span className="text-zinc-900">{dateFrom ? format(new Date(dateFrom), 'dd MMM yyyy') : 'Start'} to {dateTo ? format(new Date(dateTo), 'dd MMM yyyy') : 'Present'}</span></p>
              <p>Printed On: <span className="text-zinc-900">{format(new Date(), 'dd MMM yyyy, hh:mm a')}</span></p>
            </div>
          </div>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-y-2 border-black text-left">
                <th className="py-3 px-2 font-bold uppercase tracking-wider text-zinc-500 w-[10%]">Date</th>
                <th className="py-3 px-2 font-bold uppercase tracking-wider text-zinc-500 w-[20%]">Entity</th>
                <th className="py-3 px-2 font-bold uppercase tracking-wider text-zinc-500 w-[15%]">Agent / Delivery</th>
                <th className="py-3 px-2 text-center font-bold uppercase tracking-wider text-zinc-500 w-[5%]">Qty</th>
                <th className="py-3 px-2 font-bold uppercase tracking-wider text-zinc-500 w-[10%]">Expiry</th>
                <th className="py-3 px-2 font-bold uppercase tracking-wider text-zinc-500 w-[20%]">Sequence Range</th>
                <th className="py-3 px-2 text-right font-bold uppercase tracking-wider text-zinc-500 w-[10%]">Fee (₹)</th>
                <th className="py-3 px-2 text-center font-bold uppercase tracking-wider text-zinc-500 w-[10%]">Pmt Mode</th>
              </tr>
            </thead>
            <tbody>
              {filteredChallans.map(c => (
                <tr key={c.id} className="border-b border-zinc-200">
                  <td className="py-3 px-2 text-zinc-700 font-medium">{format(new Date(c.created_at), 'dd-MM-yy')}</td>
                  <td className="py-3 px-2 font-bold text-zinc-900">{c.event_name ? `Event: ${c.event_name}` : c.voucher_distributors?.distributor_name}</td>
                  <td className="py-3 px-2 text-zinc-700">{c.event_name ? 'Digital' : (c.delivery_agent || 'Self Pickup')}</td>
                  <td className="py-3 px-2 text-center font-bold text-zinc-900">{c.quantity}</td>
                  <td className="py-3 px-2 text-zinc-700">{c.expiry_date ? format(new Date(c.expiry_date), 'dd-MM-yy') : 'N/A'}</td>
                  <td className="py-3 px-2 font-mono text-[10px] text-zinc-600 bg-zinc-50">
                    {reportSequences[c.id]?.start} <span className="text-zinc-400 mx-1">to</span> {reportSequences[c.id]?.end}
                  </td>
                  <td className="py-3 px-2 text-right font-bold text-zinc-900">₹{(c.total_amount || 0).toLocaleString()}</td>
                  <td className="py-3 px-2 text-center text-[10px] font-bold uppercase tracking-wider text-zinc-500">{c.payment_mode}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-8 pt-4 border-t border-zinc-200 text-center flex items-center justify-center gap-2">
            <div className="h-4 w-4 bg-zinc-900 rounded-sm" />
            <p className="text-[10px] font-bold text-zinc-400 tracking-widest uppercase">Powered By Biillo ERP</p>
          </div>
        </div>
      </div>
    </div>
  )
}