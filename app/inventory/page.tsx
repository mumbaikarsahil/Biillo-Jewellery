"use client"

import React, { useEffect, useState, useMemo, useRef, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useReactToPrint } from "react-to-print"
import html2canvas from "html2canvas"
import QRCode from "react-qr-code"
import { Badge } from "@/components/ui/badge"


import { 
  Search, Printer, Edit2, Check, X, Store, Truck, 
  RefreshCw, Database, Package, Calculator, Gem, Hammer, 
  Upload, Eye, Image as ImageIcon, CheckCircle2, Box, Layers, Wrench, Clock, CalendarDays,
  Loader2, Filter, IndianRupee, UserCircle, CheckSquare, Sparkles, Mic, ChevronDown, Download, FileText, History, ArrowRightLeft, ChevronLeft, ChevronRight, ZoomIn, ShieldAlert, Gift, Plus
} from "lucide-react"

import { useAuth } from "@/hooks/useAuth"
import { useStoreLocation } from "@/hooks/useStoreLocation"
import { supabase } from "@/lib/supabaseClient"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { 
  Table, TableBody, TableCell, TableHead, 
  TableHeader, TableRow 
} from "@/components/ui/table"
import { 
  Dialog, DialogContent, DialogHeader, 
  DialogTitle, DialogDescription, DialogFooter
} from "@/components/ui/dialog"
import { 
  Select, SelectContent, SelectItem, 
  SelectTrigger, SelectValue 
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { ItemTagPreview } from "@/components/ItemTagPreview"

import imageCompression from 'browser-image-compression'

const PAGE_SIZE = 50;

// ===========================================================================
// GLOBAL HELPER: SMART STONE FALLBACK
// ===========================================================================
const getStoneTotals = (item: any) => {
  if (!item) return { solWt: 0, solPcs: 0, meleeWt: 0, meleePcs: 0, aggWt: 0, aggPcs: 0, stnWt: 0, stnPcs: 0 };

  const solWt = Number(item.solitaire_weight_cts || 0);
  const solPcs = Number(item.solitaire_pieces || 0);
  const meleeWt = Number(item.melee_weight_cts || 0);
  const meleePcs = Number(item.melee_pieces || 0);
  const fallbackWt = Number(item.total_stone_weight_cts || 0);
  const fallbackPcs = Number(item.total_stone_pieces || 0);

  const aggWt = (solWt > 0 || meleeWt > 0) ? (solWt + meleeWt) : fallbackWt;
  const aggPcs = (solPcs > 0 || meleePcs > 0) ? (solPcs + meleePcs) : fallbackPcs;

  let stnWt = meleeWt;
  let stnPcs = meleePcs;
  if (meleeWt === 0 && meleePcs === 0 && (fallbackWt > 0 || fallbackPcs > 0)) {
     stnWt = fallbackWt;
     stnPcs = fallbackPcs;
  }

  return { solWt, solPcs, meleeWt, meleePcs, aggWt, aggPcs, stnWt, stnPcs };
}

const formatDateTime = (isoString: string) => {
  if (!isoString) return "Unknown"
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(new Date(isoString))
}

const formatDateShort = (isoString: string) => {
  if (!isoString) return "Unknown"
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: '2-digit'
  }).format(new Date(isoString))
}

export interface AuditLogEntry {
  timestamp: string;
  user_name: string;
  reason: string;
  changes: string;
}

interface InventoryItem {
  id: string
  _type: 'inventory' | 'repair' 
  barcode: string
  sku_reference: string
  item_category: string
  item_size: string
  metal_type: string
  purity_karat: string
  purity_percent: number
  gross_weight_g: number
  net_weight_g: number
  total_stone_weight_cts: number
  total_stone_pieces: number
  solitaire_weight_cts: number
  solitaire_pieces: number
  melee_weight_cts: number
  melee_pieces: number
  color_stone_weight_cts: number
  color_stone_pieces: number
  mrp: number | null
  status: string
  warehouse_id: string
  is_exchanged: boolean
  is_custom_order: boolean
  is_repair_ticket: boolean
  is_sp_item: boolean 
  custom_order_id: string | null
  origin_name?: string
  custom_orders?: { id: string; order_number: string; origin?: { name: string } }
  karigars?: { full_name: string; karigar_code: string } | null
  created_from_job_bag?: { karigar_id?: string; karigars?: { full_name: string; karigar_code: string } } | null
  huid_code: string | null
  hsn_code: string | null
  image_url: string | null
  remarks: string | null
  audit_history?: AuditLogEntry[] | null 
  metal_color: string | null
  diamond_shape: string | null
  diamond_color: string | null
  diamond_clarity: string | null
  cost_price: number | null
  cost_metal: number
  cost_stone: number
  cost_making: number
  cost_total: number
  wastage_weight_g: number
  label_1: string | null
  label_2: string | null
  created_at: string
  updated_at: string
  last_status_change_at: string
  expected_delivery_date?: string | null;
}

const GeminiLoader = () => (
  <div className="absolute inset-0 z-10 bg-white/70 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
    <div className="relative flex items-center justify-center gap-1.5 mb-3">
      <Sparkles className="w-5 h-5 text-[#4285F4] animate-pulse" style={{ animationDelay: '0ms', animationDuration: '1.5s' }} />
      <Sparkles className="w-8 h-8 text-[#9b72cb] animate-pulse" style={{ animationDelay: '200ms', animationDuration: '1.5s' }} />
      <Sparkles className="w-5 h-5 text-[#d96570] animate-pulse" style={{ animationDelay: '400ms', animationDuration: '1.5s' }} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#4285F4] via-[#9b72cb] to-[#d96570] blur-xl opacity-30 animate-pulse" />
    </div>
    <span className="text-[11px] font-black uppercase tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-r from-[#4285F4] to-[#d96570] animate-pulse">
      AI Syncing Vault...
    </span>
  </div>
)

export default function InventoryPage() {
  const { appUser } = useAuth()
  const router = useRouter()
  
  const [items, setItems] = useState<InventoryItem[]>([])
  const [itemCache, setItemCache] = useState<Record<string, any>>({})

  const [loading, setLoading] = useState(true)
  const [isFetchingMore, setIsFetchingMore] = useState(false)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState<number>(50) 
  const [hasMore, setHasMore] = useState(true)
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const scrollPositionRef = useRef<number>(0);

  const [warehouses, setWarehouses] = useState<any[]>([])
  const { isHQ, isLocked, selectedLocation, setSelectedLocation } = useStoreLocation()
  
  const [userRole, setUserRole] = useState<string>('sales_person') 
  const canEdit = ['owner', 'manager', 'operations_manager'].includes(userRole)
  const canChangeStatus = ['owner', 'manager'].includes(userRole)
  
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [editingMrpId, setEditingId] = useState<string | null>(null)
  const [editingMrpVal, setEditingMrpVal] = useState<string>('')
  
  const [fullEditItem, setFullEditItem] = useState<InventoryItem | null>(null)
  const [fullEditForm, setFullEditForm] = useState<any>({})
  const [isSavingFullEdit, setIsSavingFullEdit] = useState(false)

  const [viewItem, setViewItem] = useState<InventoryItem | null>(null)
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null)

  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('') 
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [filterCategory, setFilterCategory] = useState<string[]>([])
  const [filterPurity, setFilterPurity] = useState<string[]>([])
  const [filterClarity, setFilterClarity] = useState<string[]>([])
  
  const [filterSolitaire, setFilterSolitaire] = useState<string>('all') 
  const [filterDiaWt, setFilterDiaWt] = useState<string>('all') 
  const [filterOrderItem, setFilterOrderItem] = useState<'all' | 'order_only' | 'stock_only'>('all');

  const [activeTab, setActiveTab] = useState<string>("active")
  
  const [maxCatalogPrice, setMaxCatalogPrice] = useState(1000000)
  const [priceRange, setPriceRange] = useState<number[]>([0, 1000000])
  const [debouncedPriceRange, setDebouncedPriceRange] = useState<number[]>([0, 1000000]) 
  const [isPriceFilterActive, setIsPriceFilterActive] = useState(false)

  const [openDropdown, setOpenDropdown] = useState<string | null>(null)

  const [counts, setCounts] = useState({ active: 0, exchange: 0, buyback: 0, repair: 0, others: 0, sold: 0, gifting: 0, packaging: 0, sp_items: 0 })
  const [isFetchingGlobal, setIsFetchingGlobal] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)

  // Gifting Inventory State
  const [giftingItems, setGiftingItems] = useState<any[]>([])
  const [isAddGiftModalOpen, setIsAddGiftModalOpen] = useState(false)
  const [isAddingGift, setIsAddingGift] = useState(false)
  const [giftForm, setGiftForm] = useState({ item_name: 'Golden Rose', warehouse_id: '', quantity: 1 })

  // Packaging Inventory State
  const [packagingItems, setPackagingItems] = useState<any[]>([])
  const [isAddPackagingModalOpen, setIsAddPackagingModalOpen] = useState(false)
  const [isAddingPackaging, setIsAddingPackaging] = useState(false)
  const [isCustomCategoryInput, setIsCustomCategoryInput] = useState(false)
  const [packagingForm, setPackagingForm] = useState({ item_name: '', item_category: 'Ring Box',custom_category: '', warehouse_id: '', quantity: 1 })
  
  // Consumable Partial Transfer State
  const [isConsumableTransferOpen, setIsConsumableTransferOpen] = useState(false);
  const [consumableToTransfer, setConsumableToTransfer] = useState<any>(null);
  const [consumableTransferForm, setConsumableTransferForm] = useState({ quantity: 1, to_warehouse_id: '' });
  const [isTransferringConsumable, setIsTransferringConsumable] = useState(false);

  // --- Inventory Management Modals (Add / Deduct) ---
  const [manageStockItem, setManageStockItem] = useState<any>(null)
  const [isManageStockModalOpen, setIsManageStockModalOpen] = useState(false)
  const [manageStockForm, setManageStockForm] = useState({ 
    action: 'add', 
    quantity: 1, 
    reason: '' 
  })
  const [isManagingStock, setIsManagingStock] = useState(false)
  const [diamondRates, setDiamondRates] = useState<Record<string, number>>({})

  const [isCalcModalOpen, setCalcModalOpen] = useState(false)
  const [calcStep, setCalcStep] = useState<'params' | 'preview'>('params')
  const [isCalculating, setIsCalculating] = useState(false)
  const [base24kRate, setBase24kRate] = useState<number>(7250) 
  const [goldRates, setGoldRates] = useState<Record<string, number>>({}) 
  const [previewData, setPreviewData] = useState<any[]>([])
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [calcParams, setCalcParams] = useState({ diamondRatePerCt: 25000, markupPercent: 80, flatCharge: 8000, roundUpTo: 50 })

  const [uniqueCategories, setUniqueCategories] = useState<string[]>([])
  const [uniquePurities, setUniquePurities] = useState<string[]>([])
  const [uniqueClaritiesFilter, setUniqueClaritiesFilter] = useState<string[]>([])

  const printRef = useRef<HTMLDivElement>(null)
  
  const handleBulkPrint = useReactToPrint({ 
    contentRef: printRef,
    documentTitle: `Bulk-Inventory-Tags` 
  })
  
  const itemsToPrint = useMemo(() => {
    return selectedIds.map(id => itemCache[id]).filter(Boolean) as InventoryItem[];
  }, [selectedIds, itemCache]);

  const logInventoryAction = async (action: string, itemId: string | null, details: string, itemType: string = 'inventory') => {
    if (!appUser) return;
    try {
      await supabase.from('inventory_audit_logs').insert({
        company_id: appUser.company_id,
        warehouse_id: selectedLocation !== 'ALL' ? selectedLocation : null,
        user_name: appUser.full_name || 'System User',
        action: action.toUpperCase(),
        item_id: itemId,
        item_type: itemType,
        reason: details,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.warn("Silent Audit Log Failure:", error);
    }
  };

  const executeSmartSearch = useCallback(() => {
    if (!searchTerm.trim()) {
      setDebouncedSearch('')
      return
    }

    let q = searchTerm.toLowerCase()
    let magicalUpdate = false
    let isSoldContext = false

    const rangeMatch = q.match(/(?:between|from)?\s*(?:rs\.?|inr|₹)?\s*(\d+)\s*(?:to|-|and)\s*(?:rs\.?|inr|₹)?\s*(\d+)/i)
    if (rangeMatch) {
      setPriceRange([parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10)])
      setIsPriceFilterActive(true); magicalUpdate = true; q = q.replace(rangeMatch[0], '')
    } else {
      const underMatch = q.match(/(?:under|below|less than)\s*(?:rs\.?|inr|₹)?\s*(\d+)/i)
      if (underMatch) {
        setPriceRange([0, parseInt(underMatch[1], 10)])
        setIsPriceFilterActive(true); magicalUpdate = true; q = q.replace(underMatch[0], '')
      } else {
        const overMatch = q.match(/(?:over|above|more than)\s*(?:rs\.?|inr|₹)?\s*(\d+)/i)
        if (overMatch) {
          setPriceRange([parseInt(overMatch[1], 10), maxCatalogPrice])
          setIsPriceFilterActive(true); magicalUpdate = true; q = q.replace(overMatch[0], '')
        }
      }
    }

    const karatMatch = q.match(/\b(24|22|18|14|10|9)\s*(?:k|karat|ct|carats?|karats?)\b/i)
    if (karatMatch) {
      const kVal = karatMatch[1] + "K"
      setFilterPurity(prev => { if (!prev.includes(kVal)) { magicalUpdate = true; return [...prev, kVal]; } return prev; });
      q = q.replace(karatMatch[0], '')
    }

    const clarityMatch = q.match(/\b(VVS|VS|VVS-VS|VVS1|VVS2|VS1|VS2|SI|SI1|SI2|I1|I2|I3)\b/i)
    if (clarityMatch) {
      const cVal = clarityMatch[1].toUpperCase()
      setFilterClarity(prev => { if (!prev.includes(cVal)) { magicalUpdate = true; return [...prev, cVal]; } return prev; });
      q = q.replace(clarityMatch[0], '')
    }

    const hasSolMatch = q.match(/(?:with|has)\s*solitaire/i)
    if (hasSolMatch) {
      setFilterSolitaire('has_solitaire'); magicalUpdate = true; q = q.replace(hasSolMatch[0], '')
    }
    const noSolMatch = q.match(/(?:no|without)\s*solitaire/i)
    if (noSolMatch) {
      setFilterSolitaire('no_solitaire'); magicalUpdate = true; q = q.replace(noSolMatch[0], '')
    }

    const belowDiaMatch = q.match(/(?:under|below|less than)\s*0?\.?20\s*(?:ct|cts|carat)/i)
    if (belowDiaMatch) {
      setFilterDiaWt('below_0.20'); magicalUpdate = true; q = q.replace(belowDiaMatch[0], '')
    }
    const aboveDiaMatch = q.match(/(?:over|above|more than)\s*0?\.?20\s*(?:ct|cts|carat)/i)
    if (aboveDiaMatch) {
      setFilterDiaWt('above_0.20'); magicalUpdate = true; q = q.replace(aboveDiaMatch[0], '')
    }

    setFilterStatus(prev => {
      let updated = [...prev]; let changed = false;
      const statusMap = [
        { words: ['in stock', 'available', 'instock'], id: 'in_stock' },
        { words: ['sold', 'delivered', 'archive'], id: 'sold' },
        { words: ['transit', 'in transit'], id: 'transit' }
      ]
      for (const s of statusMap) {
        for (const word of s.words) {
          const regex = new RegExp(`\\b${word}\\b`, 'gi')
          if (regex.test(q)) {
            if (!updated.includes(s.id)) { updated.push(s.id); changed = true; magicalUpdate = true; }
            if (s.id === 'sold') isSoldContext = true; 
            q = q.replace(regex, '')
          }
        }
      }
      return changed ? updated : prev
    })

    for (const w of warehouses) {
      const wName = w.name.toLowerCase();
      const keys = wName.replace(/(branch|main office|jewellers)/g, '').trim().split(' ').filter((k: string) => k.length > 3);
      if (wName.includes('ghaktopar')) keys.push('ghatkopar');
      if (wName.includes('dombivali')) keys.push('dombivli');
      if (wName.includes('andheri')) keys.push('andheri');
      if (wName.includes('pavitran')) keys.push('pavitram');

      const matchedKey = keys.find((k: string) => new RegExp(`\\b${k}\\b`, 'i').test(q));
      if (matchedKey) {
        if (w.id !== selectedLocation) { setSelectedLocation(w.id); magicalUpdate = true; }
        q = q.replace(new RegExp(`\\b${matchedKey}\\b`, 'gi'), '');
        break;
      }
    }

    setFilterCategory(prev => {
      let updated = [...prev]; let changed = false;
      const catMappings: Record<string, string[]> = {
        'PENDANT': ['pendant', 'pendants'],
        'BANGLE': ['bangle', 'bangles'],
        'BRACELET': ['bracelet', 'bracelets'],
        'TANMANIA': ['tanmania', 'tanmanias'],
        'NOSEPIN': ['nosepin', 'nosepins', 'nose pin', 'nose pins'],
        'TOPS': ['top', 'tops', 'earring', 'earrings'],
        'NECKLACE SET': ['necklace', 'necklaces', 'set', 'sets'],
        'LADIES RING': ['ring', 'rings', 'ladies ring'],
        'GENTS RING': ['ring', 'rings', 'gents ring', 'mens ring'],
        'GENTS STUD': ['stud', 'studs']
      }
      for (const [dbCategory, aliases] of Object.entries(catMappings)) {
        for (const alias of aliases) {
          const regex = new RegExp(`\\b${alias}\\b`, 'gi')
          if (regex.test(q)) {
            if (alias === 'ring' || alias === 'rings') {
              if (q.includes('gent') || q.includes('men')) { if (!updated.includes('GENTS RING')) { updated.push('GENTS RING'); changed = true; magicalUpdate = true; } }
              else if (q.includes('lad') || q.includes('women')) { if (!updated.includes('LADIES RING')) { updated.push('LADIES RING'); changed = true; magicalUpdate = true; } }
              else {
                if (!updated.includes('GENTS RING')) { updated.push('GENTS RING'); changed = true; magicalUpdate = true; }
                if (!updated.includes('LADIES RING')) { updated.push('LADIES RING'); changed = true; magicalUpdate = true; }
              }
            } else {
              if (!updated.includes(dbCategory)) { updated.push(dbCategory); changed = true; magicalUpdate = true; }
            }
            q = q.replace(regex, '')
          }
        }
      }
      return changed ? updated : prev
    })

    if (magicalUpdate) toast.success("✨ AI Search extracted your parameters & applied filters!")
    if (isSoldContext) setActiveTab("sold")

    const cleanSearch = q.replace(/\b(in|at|from|find|show|me|the|all|branch|store|where|are|with|price|cost|under|over|above|below)\b/gi, '').replace(/\s+/g, ' ').trim()
    setDebouncedSearch(cleanSearch)

  }, [searchTerm, warehouses, selectedLocation, maxCatalogPrice, isHQ, setSelectedLocation])

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault(); executeSmartSearch();
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => { executeSmartSearch() }, 1500)
    return () => clearTimeout(timer)
  }, [searchTerm, executeSmartSearch])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPriceRange(priceRange), 500)
    return () => clearTimeout(timer)
  }, [priceRange])

  useEffect(() => {
    const fetchInitialData = async () => {
      if (!appUser) return
      try {
        const { data: profile } = await supabase.from('profiles').select('role').eq('id', appUser.user_id || appUser.id).maybeSingle()
        if (profile) setUserRole(profile.role)

        const { data: whData } = await supabase.from('warehouses').select('*').eq('company_id', appUser.company_id).eq('is_active', true).order('name')
        if (whData && whData.length > 0) {
          setWarehouses(whData)
          if (!selectedLocation && isHQ) setSelectedLocation(whData[0].id)
        }

        const { data: companyData } = await supabase.from('companies').select('current_rate_24k, current_rate_diamond').eq('id', appUser.company_id).maybeSingle()
        if (companyData) {
          if (companyData.current_rate_24k) setBase24kRate(companyData.current_rate_24k)
          if (companyData.current_rate_diamond) setCalcParams(prev => ({ ...prev, diamondRatePerCt: companyData.current_rate_diamond }))
        }
        
        const { data: uniqueData } = await supabase.from('inventory_items').select('item_category, purity_karat, diamond_clarity').eq('company_id', appUser.company_id)
        if (uniqueData) {
          setUniqueCategories(Array.from(new Set(uniqueData.map(d => d.item_category))).filter(Boolean).sort());
          setUniquePurities(Array.from(new Set(uniqueData.map(d => d.purity_karat))).filter(Boolean).sort());
          setUniqueClaritiesFilter(Array.from(new Set(uniqueData.map(d => d.diamond_clarity ? d.diamond_clarity.trim().toUpperCase() : null))).filter(Boolean).sort() as string[]);
        }

      } catch (err) { toast.error('Error loading initial data') }
    }
    fetchInitialData()
  }, [appUser, isHQ])

  const buildServerQuery = (queryObj: any, tab: string) => {
    let q = queryObj.eq('company_id', appUser?.company_id);
    
    if (selectedLocation !== 'ALL') q = q.eq('warehouse_id', selectedLocation);
    if (debouncedSearch) q = q.or(`barcode.ilike.%${debouncedSearch}%,sku_reference.ilike.%${debouncedSearch}%,item_category.ilike.%${debouncedSearch}%`);
    if (filterCategory.length > 0) q = q.in('item_category', filterCategory);
    if (filterPurity.length > 0) q = q.in('purity_karat', filterPurity);
    if (filterClarity.length > 0) q = q.in('diamond_clarity', filterClarity);

    if (tab === 'sold') {
      q = q.in('status', ['sold']);
    } else if (tab === 'others') {
      q = q.in('status', [
        'received_at_ho', 'job_work_out', 'pending_repair', 
        'pending_melting', 'melting', 'disputed', 'written_off_lost', 
        'delivered', 'sold_unbilled'
      ]);
    } else {
      q = q.in('status', ['in_stock', 'in_vault', 'transit']);
      
      if (filterStatus.length > 0) {
        const validStatuses = filterStatus.filter(s => s !== 'repairs' && s !== 'exchanged');
        if (validStatuses.length > 0) q = q.in('status', validStatuses);
      }
      
      if (tab === 'sp_items') {
        q = q.eq('is_sp_item', true);
      } else if (tab === 'exchange') {
        q = q.eq('is_exchanged', true);
      } else if (tab === 'buyback') {
        q = q.ilike('item_category', '%Old Gold%');
      } else if (tab === 'active') {
        q = q.eq('is_exchanged', false);
        q = q.not('item_category', 'ilike', '%Old Gold%');
        
        // ✨ FIX: If the user explicitly searches a barcode/sku globally, bypass the restriction 
        // so SP Items appear seamlessly in the active tab search results.
        if (!debouncedSearch) {
          q = q.or('is_sp_item.eq.false,is_sp_item.is.null'); 
        }
      }
    }

    if (isPriceFilterActive && debouncedPriceRange[0] > 0) q = q.gte('mrp', debouncedPriceRange[0]);
    if (isPriceFilterActive && debouncedPriceRange[1] < maxCatalogPrice) q = q.lte('mrp', debouncedPriceRange[1]);

    if (filterSolitaire === 'has_solitaire') q = q.gt('solitaire_weight_cts', 0);
    else if (filterSolitaire === 'no_solitaire') q = q.or('solitaire_weight_cts.eq.0,solitaire_weight_cts.is.null');

    if (filterDiaWt === 'below_0.20') q = q.lt('total_stone_weight_cts', 0.20);
    else if (filterDiaWt === 'above_0.20') q = q.gte('total_stone_weight_cts', 0.20);

    if (filterOrderItem === 'order_only') q = q.eq('is_order_item', true);
    else if (filterOrderItem === 'stock_only') q = q.or('is_order_item.eq.false,is_order_item.is.null');

    return q;
  };

  useEffect(() => {
    if (!appUser) return;
    const fetchCounts = async () => {
      try {
        const getQ = (t: string) =>
          buildServerQuery(supabase.from('inventory_items').select('*', { count: 'exact', head: true }), t);

        // 1. Exchange Ledger Count
        let exQ = supabase
          .from('exchange_ledger')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') exQ = exQ.eq('warehouse_id', selectedLocation);
        if (debouncedSearch) exQ = exQ.or(`barcode.ilike.%${debouncedSearch}%,notes.ilike.%${debouncedSearch}%`);

        // 2. Buybacks Count
        let bbQ = supabase
          .from('buybacks')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') bbQ = bbQ.eq('warehouse_id', selectedLocation);
        if (debouncedSearch) {
          bbQ = bbQ.or(
            `reference_invoice_number.ilike.%${debouncedSearch}%,item_category.ilike.%${debouncedSearch}%,notes.ilike.%${debouncedSearch}%`
          );
        }

        // 3. Repair Tickets Count (checks both current & origin warehouse)
        let repQ = supabase
          .from('repair_tickets')
          .select('*', { count: 'exact', head: true })
          .eq('company_id', appUser.company_id)
          .neq('status', 'delivered');
        if (selectedLocation !== 'ALL') {
          repQ = repQ.or(`current_warehouse_id.eq.${selectedLocation},origin_warehouse_id.eq.${selectedLocation}`);
        }
        if (debouncedSearch) {
          repQ = repQ.or(
            `ticket_number.ilike.%${debouncedSearch}%,item_description.ilike.%${debouncedSearch}%,defect_notes.ilike.%${debouncedSearch}%`
          );
        }

        let giftQ = supabase.from('gifting_inventory').select('*', { count: 'exact', head: true }).eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') giftQ = giftQ.eq('warehouse_id', selectedLocation);

        let packQ = supabase.from('packaging_inventory').select('*', { count: 'exact', head: true }).eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') packQ = packQ.eq('warehouse_id', selectedLocation);

        const [a, e, b, s, r, o, g, p, sp] = await Promise.all([
          getQ('active'), exQ, bbQ, getQ('sold'), repQ, getQ('others'), giftQ, packQ, getQ('sp_items')
        ]);

        setCounts({
          active: a.count || 0,
          exchange: e.count || 0,
          buyback: b.count || 0,
          sold: s.count || 0,
          repair: r.count || 0,
          others: o.count || 0,
          gifting: g.count || 0,
          packaging: p.count || 0,
          sp_items: sp.count || 0
        });
      } catch (e) {
        console.warn("Count Fetch Error:", e);
      }
    }
    fetchCounts();
  }, [appUser, selectedLocation, debouncedSearch, filterCategory, filterPurity, filterStatus, filterClarity, debouncedPriceRange, maxCatalogPrice, isPriceFilterActive, filterSolitaire, filterDiaWt, filterOrderItem]);


  const fetchPage = async (pageToLoad: number) => {
    if (!appUser || !selectedLocation) return;
    setLoading(true);

    try {
      let combined: InventoryItem[] = [];

      if (activeTab === 'gifting') {
        let giftQuery = supabase.from('gifting_inventory').select('*').eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') giftQuery = giftQuery.eq('warehouse_id', selectedLocation);
        
        const { data, error } = await giftQuery.order('item_name');
        if (error) throw new Error(error.message);
        
        setGiftingItems(data || []);
        setItemCache(prev => {
          const next = {...prev};
          (data || []).forEach(d => { next[d.id] = { ...d, _type: 'gifting', warehouse_id: d.warehouse_id } as any });
          return next;
        });
        setLoading(false);
        return; 
      }

      if (activeTab === 'packaging') {
        let packQuery = supabase.from('packaging_inventory').select('*').eq('company_id', appUser.company_id);
        if (selectedLocation !== 'ALL') packQuery = packQuery.eq('warehouse_id', selectedLocation);
        
        const { data, error } = await packQuery.order('item_name');
        if (error) throw new Error(error.message);
        
        setPackagingItems(data || []);
        setItemCache(prev => {
          const next = {...prev};
          (data || []).forEach(d => { next[d.id] = { ...d, _type: 'packaging', warehouse_id: d.warehouse_id } as any });
          return next;
        });
        setLoading(false);
        return; 
      }

      if (activeTab === 'exchange') {
        let exQuery = supabase
          .from('exchange_ledger')
          .select(`
            *,
            inventory_items (
              id, barcode, sku_reference, item_category, item_size, metal_type, purity_karat, purity_percent,
              gross_weight_g, net_weight_g, total_stone_weight_cts, total_stone_pieces,
              solitaire_weight_cts, solitaire_pieces, melee_weight_cts, melee_pieces,
              diamond_shape, diamond_color, diamond_clarity, huid_code, hsn_code, image_url,
              warehouse_id, status, audit_history, updated_at, last_status_change_at
            )
          `)
          .eq('company_id', appUser.company_id);

        if (selectedLocation !== 'ALL') exQuery = exQuery.eq('warehouse_id', selectedLocation);
        if (debouncedSearch) exQuery = exQuery.or(`barcode.ilike.%${debouncedSearch}%,notes.ilike.%${debouncedSearch}%`);

        exQuery = exQuery
          .order('created_at', { ascending: false })
          .range(pageToLoad * pageSize, (pageToLoad + 1) * pageSize - 1);

        const { data, error } = await exQuery;
        if (error) throw new Error(error.message);

        combined = (data || []).map((ex: any) => {
          const inv = Array.isArray(ex.inventory_items) ? ex.inventory_items[0] : ex.inventory_items;
          const resolvedWarehouseId =
            inv?.warehouse_id || ex.warehouse_id || (selectedLocation !== 'ALL' ? selectedLocation : '');
          return {
            id: inv?.id || ex.id,
            _hasInventoryRow: !!inv?.id,
            _rowKey: `ex-${ex.id}`,
            _type: 'inventory' as const,
            barcode: ex.barcode || inv?.barcode || `EX-${ex.id.slice(0, 6).toUpperCase()}`,
            sku_reference: inv?.sku_reference || 'EXCHANGE',
            item_category: inv?.item_category || 'Exchanged Item',
            item_size: inv?.item_size || 'N/A',
            metal_type: inv?.metal_type || 'Gold',
            purity_karat: inv?.purity_karat || '22K',
            purity_percent: Number(inv?.purity_percent || 91.6),
            gross_weight_g: Number(inv?.gross_weight_g || 0),
            net_weight_g: Number(inv?.net_weight_g || 0),
            total_stone_weight_cts: Number(inv?.total_stone_weight_cts || 0),
            total_stone_pieces: Number(inv?.total_stone_pieces || 0),
            solitaire_weight_cts: Number(inv?.solitaire_weight_cts || 0),
            solitaire_pieces: Number(inv?.solitaire_pieces || 0),
            melee_weight_cts: Number(inv?.melee_weight_cts || 0),
            melee_pieces: Number(inv?.melee_pieces || 0),
            color_stone_weight_cts: 0,
            color_stone_pieces: 0,
            mrp: Number(ex.exchange_value || 0),
            status: inv?.status || 'in_vault',
            warehouse_id: resolvedWarehouseId,
            is_exchanged: true,
            is_custom_order: false,
            is_repair_ticket: false,
            is_sp_item: false,
            custom_order_id: null,
            karigars: null,
            created_from_job_bag: null,
            huid_code: inv?.huid_code || null,
            hsn_code: inv?.hsn_code || null,
            image_url: inv?.image_url || null,
            remarks: ex.notes || null,
            audit_history: inv?.audit_history || null,
            metal_color: null,
            diamond_shape: inv?.diamond_shape || null,
            diamond_color: inv?.diamond_color || null,
            diamond_clarity: inv?.diamond_clarity || null,
            cost_price: null,
            cost_metal: 0,
            cost_stone: 0,
            cost_making: 0,
            cost_total: 0,
            wastage_weight_g: 0,
            label_1: null,
            label_2: null,
            created_at: ex.created_at,
            updated_at: inv?.updated_at || ex.created_at,
            last_status_change_at: inv?.last_status_change_at || ex.created_at,
          };
        });
      } else if (activeTab === 'buyback') {
        let bbQuery = supabase
          .from('buybacks')
          .select(`
            *,
            buyback_items (
              id, barcode, inventory_item_id,
              inventory_items (
                id, barcode, sku_reference, item_category, item_size, metal_type, purity_karat, purity_percent,
                gross_weight_g, net_weight_g, total_stone_weight_cts, total_stone_pieces,
                diamond_shape, diamond_color, diamond_clarity, huid_code, hsn_code, image_url,
                warehouse_id, status, audit_history, updated_at, last_status_change_at
              )
            )
          `)
          .eq('company_id', appUser.company_id);

        if (selectedLocation !== 'ALL') bbQuery = bbQuery.eq('warehouse_id', selectedLocation);
        if (debouncedSearch) {
          bbQuery = bbQuery.or(
            `reference_invoice_number.ilike.%${debouncedSearch}%,item_category.ilike.%${debouncedSearch}%,notes.ilike.%${debouncedSearch}%`
          );
        }

        bbQuery = bbQuery
          .order('created_at', { ascending: false })
          .range(pageToLoad * pageSize, (pageToLoad + 1) * pageSize - 1);

        const { data, error } = await bbQuery;
        if (error) throw new Error(error.message);

        combined = (data || []).flatMap((bb: any) => {
          const linked = Array.isArray(bb.buyback_items) ? bb.buyback_items : [];
          if (linked.length > 0) {
            return linked.map((bi: any) => {
              const inv = Array.isArray(bi.inventory_items) ? bi.inventory_items[0] : bi.inventory_items;
              const resolvedWarehouseId =
                inv?.warehouse_id || bb.warehouse_id || (selectedLocation !== 'ALL' ? selectedLocation : '');
              return {
                id: inv?.id || bi.id,
                _hasInventoryRow: !!inv?.id,
                _rowKey: `bb-item-${bi.id}`,
                _type: 'inventory' as const,
                barcode: bi.barcode || inv?.barcode || bb.reference_invoice_number || `BB-${bb.id.slice(0, 6).toUpperCase()}`,
                sku_reference: inv?.sku_reference || (bb.reference_invoice_number ? `INV: ${bb.reference_invoice_number}` : 'BUYBACK'),
                item_category: inv?.item_category || bb.item_category || 'Old Gold (Buyback)',
                item_size: inv?.item_size || 'N/A',
                metal_type: inv?.metal_type || bb.metal_type || 'Gold',
                purity_karat: inv?.purity_karat || bb.purity_karat || '22K',
                purity_percent: Number(inv?.purity_percent || bb.purity_percent || 91.6),
                gross_weight_g: Number(inv?.gross_weight_g ?? bb.gross_weight_g ?? 0),
                net_weight_g: Number(inv?.net_weight_g ?? bb.net_weight_g ?? 0),
                total_stone_weight_cts: Number(inv?.total_stone_weight_cts ?? bb.total_stone_weight_cts ?? 0),
                total_stone_pieces: Number(inv?.total_stone_pieces || 0),
                solitaire_weight_cts: 0,
                solitaire_pieces: 0,
                melee_weight_cts: 0,
                melee_pieces: 0,
                color_stone_weight_cts: 0,
                color_stone_pieces: 0,
                mrp: Number(bb.net_refund || bb.gross_value || 0),
                status: inv?.status || bb.status || 'received',
                warehouse_id: resolvedWarehouseId,
                is_exchanged: false,
                is_custom_order: false,
                is_repair_ticket: false,
                is_sp_item: false,
                custom_order_id: null,
                karigars: null,
                created_from_job_bag: null,
                huid_code: inv?.huid_code || null,
                hsn_code: inv?.hsn_code || null,
                image_url: inv?.image_url || null,
                remarks: bb.notes || null,
                audit_history: inv?.audit_history || null,
                metal_color: null,
                diamond_shape: inv?.diamond_shape || bb.diamond_shape || null,
                diamond_color: inv?.diamond_color || bb.diamond_color || null,
                diamond_clarity: inv?.diamond_clarity || bb.diamond_clarity || null,
                cost_price: null,
                cost_metal: 0,
                cost_stone: 0,
                cost_making: 0,
                cost_total: 0,
                wastage_weight_g: 0,
                label_1: null,
                label_2: null,
                created_at: bb.created_at,
                updated_at: inv?.updated_at || bb.created_at,
                last_status_change_at: inv?.last_status_change_at || bb.created_at,
              };
            });
          }

          return [{
            id: bb.id,
            _hasInventoryRow: false,
            _rowKey: `bb-${bb.id}`,
            _type: 'inventory' as const,
            barcode: bb.reference_invoice_number || `BB-${bb.id.slice(0, 6).toUpperCase()}`,
            sku_reference: bb.is_external_item ? 'EXTERNAL BUYBACK' : 'BUYBACK',
            item_category: bb.item_category || 'Old Gold',
            item_size: 'N/A',
            metal_type: bb.metal_type || 'Gold',
            purity_karat: bb.purity_karat || '22K',
            purity_percent: Number(bb.purity_percent || 91.6),
            gross_weight_g: Number(bb.gross_weight_g || 0),
            net_weight_g: Number(bb.net_weight_g || 0),
            total_stone_weight_cts: Number(bb.total_stone_weight_cts || 0),
            total_stone_pieces: 0,
            solitaire_weight_cts: 0,
            solitaire_pieces: 0,
            melee_weight_cts: 0,
            melee_pieces: 0,
            color_stone_weight_cts: 0,
            color_stone_pieces: 0,
            mrp: Number(bb.net_refund || bb.gross_value || 0),
            status: bb.status || 'received',
            warehouse_id: bb.warehouse_id || (selectedLocation !== 'ALL' ? selectedLocation : ''),
            is_exchanged: false,
            is_custom_order: false,
            is_repair_ticket: false,
            is_sp_item: false,
            custom_order_id: null,
            karigars: null,
            created_from_job_bag: null,
            huid_code: null,
            hsn_code: null,
            image_url: null,
            remarks: bb.notes || null,
            audit_history: null,
            metal_color: null,
            diamond_shape: bb.diamond_shape || null,
            diamond_color: bb.diamond_color || null,
            diamond_clarity: bb.diamond_clarity || null,
            cost_price: null,
            cost_metal: 0,
            cost_stone: 0,
            cost_making: 0,
            cost_total: 0,
            wastage_weight_g: 0,
            label_1: null,
            label_2: null,
            created_at: bb.created_at,
            updated_at: bb.created_at,
            last_status_change_at: bb.created_at,
          }];
        });
      } else if (activeTab === 'repair') {
        let repQuery = supabase
          .from('repair_tickets')
          .select(`*, origin:warehouses!repair_tickets_origin_warehouse_id_fkey(name)`)
          .eq('company_id', appUser.company_id)
          .neq('status', 'delivered');

        if (selectedLocation !== 'ALL') {
          repQuery = repQuery.or(`current_warehouse_id.eq.${selectedLocation},origin_warehouse_id.eq.${selectedLocation}`);
        }
        if (debouncedSearch) {
          repQuery = repQuery.or(
            `ticket_number.ilike.%${debouncedSearch}%,item_description.ilike.%${debouncedSearch}%,defect_notes.ilike.%${debouncedSearch}%`
          );
        }

        repQuery = repQuery
          .order('created_at', { ascending: false })
          .range(pageToLoad * pageSize, (pageToLoad + 1) * pageSize - 1);

        const { data, error } = await repQuery;
        if (error) throw new Error(error.message);

        if (data) {
          combined = data.map((rep: any) => ({
            id: rep.id,
            _type: 'repair' as const,
            barcode: rep.ticket_number,
            sku_reference: 'REPAIR TICKET',
            item_category: rep.item_description || 'Repair Service',
            item_size: 'N/A',
            metal_type: String(rep.purity || '').toLowerCase().includes('925') ? 'Silver' : 'Gold',
            purity_karat: rep.purity || 'N/A',
            purity_percent: 0,
            gross_weight_g: Number(rep.gross_weight_g || 0),
            net_weight_g: Number(rep.issued_gold_g || 0),
            total_stone_weight_cts: Number(rep.diamond_weight_cts || rep.issued_diamond_cts || 0),
            total_stone_pieces: 0,
            solitaire_weight_cts: 0,
            solitaire_pieces: 0,
            melee_weight_cts: 0,
            melee_pieces: 0,
            color_stone_weight_cts: 0,
            color_stone_pieces: 0,
            mrp: Number(rep.actual_cost || rep.estimated_cost || 0),
            status: rep.status || 'received_at_store',
            warehouse_id: rep.current_warehouse_id || rep.origin_warehouse_id,
            is_exchanged: false,
            is_custom_order: false,
            is_repair_ticket: true,
            is_sp_item: false,
            custom_order_id: null,
            origin_name: rep.origin?.name || 'Unknown Branch',
            karigars: null,
            created_from_job_bag: null,
            huid_code: null,
            hsn_code: '9987',
            image_url: rep.condition_photo_url || null,
            remarks: rep.defect_notes || '',
            metal_color: 'N/A',
            diamond_shape: rep.diamond_shape || null,
            diamond_color: rep.diamond_color || null,
            diamond_clarity: rep.diamond_clarity || null,
            cost_metal: 0,
            cost_stone: 0,
            cost_making: Number(rep.labor_charges || 0),
            cost_total: Number(rep.actual_cost || rep.estimated_cost || 0),
            wastage_weight_g: 0,
            cost_price: null,
            label_1: null,
            label_2: null,
            created_at: rep.created_at,
            updated_at: rep.updated_at || rep.created_at,
            expected_delivery_date: rep.expected_delivery_date,
            last_status_change_at: rep.updated_at || rep.created_at,
            audit_history: null,
          }));
        }
      } else {
        let invQuery = supabase
          .from('inventory_items')
          .select(`*, custom_orders (id, order_number, origin:origin_warehouse_id(name)), karigars:karigar_id (full_name, karigar_code), created_from_job_bag:job_bags (karigar_id, karigars:karigar_id (full_name, karigar_code))`);

        invQuery = buildServerQuery(invQuery, activeTab);
        invQuery = invQuery
          .order('created_at', { ascending: false })
          .range(pageToLoad * pageSize, (pageToLoad + 1) * pageSize - 1);

        const { data, error } = await invQuery;
        if (error) throw new Error(error.message);

        if (data) {
          combined = data.map((item) => ({ ...item, _type: 'inventory' as const, is_repair_ticket: false }));
        }
      }

      // ✨ FIX: Always replace items for strict page-by-page navigation
      setItems(combined);

      setItemCache(prev => {
        const nextCache = { ...prev };
        combined.forEach(item => { nextCache[item.id] = item as InventoryItem });
        return nextCache;
      });

    } catch (error: any) { 
      console.error("Full Error Object:", error);
      toast.error(`Database Error: ${error.message || 'Failed to fetch the inventory list.'}`);
    } finally { 
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(0);
    fetchPage(0);
  }, [appUser, selectedLocation, debouncedSearch, filterCategory, filterPurity, filterStatus, filterClarity, filterSolitaire, filterDiaWt, debouncedPriceRange, isPriceFilterActive, activeTab, pageSize, filterOrderItem])

  const handleAddGiftStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !appUser) return;
    if (!giftForm.item_name || !giftForm.warehouse_id || giftForm.quantity <= 0) return toast.error("Invalid form details");

    setIsAddingGift(true);
    try {
      const { data: existing } = await supabase.from('gifting_inventory')
        .select('id, stock_count')
        .eq('company_id', appUser.company_id)
        .eq('warehouse_id', giftForm.warehouse_id)
        .eq('item_name', giftForm.item_name)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('gifting_inventory')
          .update({ 
            stock_count: existing.stock_count + giftForm.quantity, 
            last_updated: new Date().toISOString() 
          })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('gifting_inventory')
          .insert({
            company_id: appUser.company_id,
            warehouse_id: giftForm.warehouse_id,
            item_name: giftForm.item_name,
            stock_count: giftForm.quantity
          });
        if (error) throw error;
      }

      toast.success(`Successfully added ${giftForm.quantity} x ${giftForm.item_name}`);
      setIsAddGiftModalOpen(false);
      setGiftForm({ item_name: 'Golden Rose', warehouse_id: '', quantity: 1 });
      fetchPage(0); 
      
      setCounts(prev => ({ ...prev, gifting: prev.gifting + (existing ? 0 : 1) }));
    } catch (err: any) {
      toast.error("Failed to add gift stock: " + err.message);
    } finally {
      setIsAddingGift(false);
    }
  };

  const handleAddPackagingStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !appUser) return;
    
    // Determine the final category string
    const finalCategory = packagingForm.item_category === 'Other' 
      ? packagingForm.custom_category.trim() 
      : packagingForm.item_category;

    if (!packagingForm.item_name || !packagingForm.warehouse_id || packagingForm.quantity <= 0 || !finalCategory) {
      return toast.error("Please fill in all required details.");
    }

    setIsAddingPackaging(true);
    try {
      const { data: existing } = await supabase.from('packaging_inventory')
        .select('id, stock_count')
        .eq('company_id', appUser.company_id)
        .eq('warehouse_id', packagingForm.warehouse_id)
        .eq('item_name', packagingForm.item_name)
        .eq('item_category', finalCategory)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('packaging_inventory')
          .update({ 
            stock_count: existing.stock_count + packagingForm.quantity, 
            last_updated: new Date().toISOString() 
          })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('packaging_inventory')
          .insert({
            company_id: appUser.company_id,
            warehouse_id: packagingForm.warehouse_id,
            item_name: packagingForm.item_name,
            item_category: finalCategory,
            stock_count: packagingForm.quantity
          });
        if (error) throw error;
      }

      toast.success(`Successfully added ${packagingForm.quantity} x ${packagingForm.item_name}`);
      setIsAddPackagingModalOpen(false);
      
      setPackagingForm({ item_name: '', item_category: 'Ring Box', custom_category: '', warehouse_id: '', quantity: 1 });
      setIsCustomCategoryInput(false);
      
      fetchPage(0); 
      setCounts(prev => ({ ...prev, packaging: prev.packaging + (existing ? 0 : 1) }));
    } catch (err: any) {
      toast.error("Failed to add packaging stock: " + err.message);
    } finally {
      setIsAddingPackaging(false);
    }
  };

  const handleManageStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !appUser || !manageStockItem) return;
    if (manageStockForm.quantity <= 0) return toast.error("Quantity must be greater than 0");
    if (!manageStockForm.reason.trim()) return toast.error("Audit reason is required.");

    setIsManagingStock(true);
    try {
      const table = activeTab === 'gifting' ? 'gifting_inventory' : 'packaging_inventory';
      
      const multiplier = manageStockForm.action === 'add' ? 1 : -1;
      const changeAmount = manageStockForm.quantity * multiplier;
      const newTotal = manageStockItem.stock_count + changeAmount;

      if (newTotal < 0) return toast.error("Cannot deduct more than current stock!");

      const { error } = await supabase.from(table)
        .update({ 
          stock_count: newTotal, 
          last_updated: new Date().toISOString() 
        })
        .eq('id', manageStockItem.id);
      
      if (error) throw error;

      const auditLog = {
        company_id: appUser.company_id,
        warehouse_id: manageStockItem.warehouse_id,
        item_id: manageStockItem.id,
        item_type: activeTab,
        action: manageStockForm.action.toUpperCase(),
        quantity_changed: manageStockForm.quantity,
        previous_stock: manageStockItem.stock_count,
        new_stock: newTotal,
        reason: manageStockForm.reason.trim(),
        user_name: appUser.full_name || 'System User'
      };

      const { error: auditError } = await supabase.from('inventory_audit_logs').insert(auditLog);
      if (auditError) console.warn("Audit Log Warning:", auditError);

      toast.success(`Successfully ${manageStockForm.action === 'add' ? 'added' : 'deducted'} ${manageStockForm.quantity} items.`);
      setIsManageStockModalOpen(false);
      fetchPage(0); 
    } catch (err: any) {
      toast.error("Failed to update stock: " + err.message);
    } finally {
      setIsManagingStock(false);
    }
  };

  const handleConsumableTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appUser || !consumableToTransfer) return;

    if (!consumableTransferForm.to_warehouse_id) {
      return toast.error("Please select a destination branch.");
    }

    if (consumableTransferForm.quantity <= 0 || consumableTransferForm.quantity > consumableToTransfer.stock_count) {
      return toast.error("Invalid quantity. Cannot transfer more than current stock.");
    }
    
    if (consumableTransferForm.to_warehouse_id === consumableToTransfer.warehouse_id) {
      return toast.error("Cannot transfer to the same location.");
    }

    setIsTransferringConsumable(true);
    const tableName = consumableToTransfer._type === 'gifting' ? 'gifting_inventory' : 'packaging_inventory';

    try {
      // 1. Deduct from current warehouse
      const newSourceStock = consumableToTransfer.stock_count - consumableTransferForm.quantity;
      await supabase.from(tableName)
        .update({ stock_count: newSourceStock, last_updated: new Date().toISOString() })
        .eq('id', consumableToTransfer.id);

      // 2. Check if destination warehouse already has this item
      const { data: targetItem } = await supabase.from(tableName)
        .select('id, stock_count')
        .eq('warehouse_id', consumableTransferForm.to_warehouse_id)
        .eq('company_id', appUser.company_id)
        .eq('item_name', consumableToTransfer.item_name)
        .maybeSingle();

      if (targetItem) {
        // Add to existing stack
        await supabase.from(tableName)
          .update({ stock_count: targetItem.stock_count + consumableTransferForm.quantity, last_updated: new Date().toISOString() })
          .eq('id', targetItem.id);
      } else {
        // Create new stack at destination
        const insertPayload = {
          company_id: appUser.company_id,
          warehouse_id: consumableTransferForm.to_warehouse_id,
          item_name: consumableToTransfer.item_name,
          stock_count: consumableTransferForm.quantity,
          ...(tableName === 'packaging_inventory' && { item_category: consumableToTransfer.item_category })
        };
        await supabase.from(tableName).insert(insertPayload);
      }

      logInventoryAction(
        'PARTIAL_TRANSFER', 
        consumableToTransfer.id, 
        `Transferred ${consumableTransferForm.quantity} units to ${getWarehouseName(consumableTransferForm.to_warehouse_id)}`, 
        consumableToTransfer._type
      );

      toast.success(`Successfully transferred ${consumableTransferForm.quantity} units.`);
      setIsConsumableTransferOpen(false);
      fetchPage(0); // Refresh UI
    } catch (err: any) {
      toast.error("Transfer failed: " + err.message);
    } finally {
      setIsTransferringConsumable(false);
    }
  };

  const handleSelectAllGlobal = async () => {
    if (!appUser || activeTab === 'gifting' || activeTab === 'packaging') return;
    setIsFetchingGlobal(true)
    try {
      let allFetchedData: any[] = [];
      let start = 0; const limit = 1000; let hasMoreLoop = true;

      while (hasMoreLoop) {
        if (activeTab === 'repair') {
           let repQ = supabase.from('repair_tickets').select('*').eq('company_id', appUser.company_id).neq('status', 'delivered');
           if (selectedLocation !== 'ALL') repQ = repQ.eq('origin_warehouse_id', selectedLocation);
           if (debouncedSearch) repQ = repQ.or(`ticket_number.ilike.%${debouncedSearch}%,item_description.ilike.%${debouncedSearch}%`);
           repQ = repQ.range(start, start + limit - 1);
           const { data, error } = await repQ;
           if (error) throw error;
           if (data && data.length > 0) {
            const mapped = data.map(rep => ({
              id: rep.id, _type: 'repair' as const, barcode: rep.ticket_number, sku_reference: 'REPAIR TICKET', item_category: rep.item_description || 'Repair Service',
              item_size: 'N/A', metal_type: 'Mixed', purity_karat: rep.purity || 'N/A', purity_percent: 0, gross_weight_g: rep.gross_weight_g || 0, 
              net_weight_g: rep.issued_gold_g || 0, total_stone_weight_cts: rep.issued_diamond_cts || 0, total_stone_pieces: 0, solitaire_weight_cts: 0, solitaire_pieces: 0, melee_weight_cts: 0,
              melee_pieces: 0, color_stone_weight_cts: 0, color_stone_pieces: 0, mrp: rep.actual_cost || 0, status: rep.status,
              warehouse_id: rep.status === 'fixed_ready_for_dispatch' && warehouses.find(w => w.name.includes('HQ'))?.id ? warehouses.find(w => w.name.includes('HQ'))?.id || rep.origin_warehouse_id : rep.origin_warehouse_id, 
              is_exchanged: false, is_custom_order: false, is_repair_ticket: true, is_sp_item: false, custom_order_id: null, origin_name: '', 
              karigars: null, created_from_job_bag: null, huid_code: null, hsn_code: '9987', image_url: rep.condition_photo_url || null, remarks: rep.issue_description || '', metal_color: 'N/A', diamond_shape: rep.stone_shape || null, diamond_color: null,
              diamond_clarity: null, cost_metal: 0, cost_stone: 0, cost_making: rep.labor_charges || 0, cost_total: rep.actual_cost || 0, wastage_weight_g: 0,
              cost_price: null, label_1: null, label_2: null,
              created_at: rep.created_at, updated_at: rep.updated_at, expected_delivery_date: rep.expected_delivery_date, last_status_change_at: rep.updated_at,
              audit_history: null 
            }));
            allFetchedData = [...allFetchedData, ...mapped];
          }
           if (!data || data.length < limit) hasMoreLoop = false; else start += limit;
        } else {
           let globalQuery = supabase.from('inventory_items')
             .select('id, barcode, sku_reference, item_category, item_size, metal_type, purity_karat, purity_percent, gross_weight_g, net_weight_g, total_stone_weight_cts, solitaire_weight_cts, melee_weight_cts, mrp, status, warehouse_id, is_exchanged, is_sp_item, diamond_shape, diamond_color, diamond_clarity, image_url, audit_history')
           globalQuery = buildServerQuery(globalQuery, activeTab); 
           globalQuery = globalQuery.range(start, start + limit - 1);
           const { data, error } = await globalQuery;
           if (error) throw error;
           if (data && data.length > 0) {
             const typedData = data.map(d => ({ ...d, _type: 'inventory', is_repair_ticket: false } as InventoryItem));
             allFetchedData = [...allFetchedData, ...typedData];
           }
           if (!data || data.length < limit) hasMoreLoop = false; else start += limit;
        }
      }

      setItemCache(prev => {
        const nextCache = { ...prev };
        allFetchedData.forEach(item => { nextCache[item.id] = item as InventoryItem });
        return nextCache;
      });
      
      setSelectedIds(prev => Array.from(new Set([...prev, ...allFetchedData.map(item => item.id)])));
      toast.success(`Selected ${allFetchedData.length} valid items in this tab.`)
    } catch (error) {
      toast.error("Failed to fetch global database items.")
    } finally {
      setIsFetchingGlobal(false)
    }
  }

  const handleExportCsv = async (exportMode: 'filtered' | 'selected' = 'filtered') => {
    if (!appUser) return;
    if (activeTab === 'gifting' || activeTab === 'packaging') {
      return toast.error("Photo SKU export is only available for jewellery & repair tabs.");
    }

    setIsExportingCsv(true);
    const totalExpected =
      exportMode === 'selected'
        ? selectedIds.length
        : counts[activeTab as keyof typeof counts] || 0;

    const toastId = toast.loading(
      `Preparing export (0 / ${totalExpected.toLocaleString()} items)...`
    );

    try {
      let rowsToExport: any[] = [];
      const selectCols =
        'id, barcode, sku_reference, item_category, item_size, metal_type, purity_karat, gross_weight_g, net_weight_g, total_stone_weight_cts, solitaire_weight_cts, melee_weight_cts, diamond_shape, diamond_color, diamond_clarity, huid_code, mrp, status, warehouse_id, image_url';

      if (exportMode === 'selected') {
        if (selectedIds.length === 0) {
          toast.dismiss(toastId);
          return toast.error("No items selected to export.");
        }

        // Fetch selected IDs in chunks of 300 (avoids URL length & 1000-row caps)
        const idChunkSize = 300;
        for (let i = 0; i < selectedIds.length; i += idChunkSize) {
          const idChunk = selectedIds.slice(i, i + idChunkSize);

          if (activeTab === 'repair') {
            const { data, error } = await supabase
              .from('repair_tickets')
              .select('id, ticket_number, item_description, purity, gross_weight_g, issued_gold_g, issued_diamond_cts, actual_cost, status, origin_warehouse_id, condition_photo_url')
              .in('id', idChunk);
            if (error) throw error;
            if (data) {
              rowsToExport.push(
                ...data.map((r: any) => ({
                  barcode: r.ticket_number,
                  sku_reference: 'REPAIR TICKET',
                  item_category: r.item_description || 'Repair',
                  item_size: 'N/A',
                  metal_type: 'Mixed',
                  purity_karat: r.purity || '',
                  gross_weight_g: r.gross_weight_g || 0,
                  net_weight_g: r.issued_gold_g || 0,
                  total_stone_weight_cts: r.issued_diamond_cts || 0,
                  mrp: r.actual_cost || 0,
                  status: r.status,
                  warehouse_id: r.origin_warehouse_id,
                  image_url: r.condition_photo_url || '',
                }))
              );
            }
          } else {
            const { data, error } = await supabase
              .from('inventory_items')
              .select(selectCols)
              .in('id', idChunk);
            if (error) throw error;
            if (data) rowsToExport.push(...data);
          }

          toast.loading(
            `Fetching selected items (${rowsToExport.length.toLocaleString()} / ${selectedIds.length.toLocaleString()})...`,
            { id: toastId }
          );
        }
      } else {
        // Part-by-part 1,000-row pagination for all items matching activeTab + current filters
        let start = 0;
        const chunkSize = 1000;
        let hasMoreRows = true;

        while (hasMoreRows) {
          if (activeTab === 'repair') {
            let repQ = supabase
              .from('repair_tickets')
              .select('id, ticket_number, item_description, purity, gross_weight_g, issued_gold_g, issued_diamond_cts, actual_cost, status, origin_warehouse_id, condition_photo_url')
              .eq('company_id', appUser.company_id)
              .neq('status', 'delivered')
              .order('created_at', { ascending: false })
              .range(start, start + chunkSize - 1);

            if (selectedLocation !== 'ALL') repQ = repQ.eq('origin_warehouse_id', selectedLocation);
            if (debouncedSearch) repQ = repQ.or(`ticket_number.ilike.%${debouncedSearch}%,item_description.ilike.%${debouncedSearch}%`);

            const { data, error } = await repQ;
            if (error) throw error;

            if (data && data.length > 0) {
              rowsToExport.push(
                ...data.map((r: any) => ({
                  barcode: r.ticket_number,
                  sku_reference: 'REPAIR TICKET',
                  item_category: r.item_description || 'Repair',
                  item_size: 'N/A',
                  metal_type: 'Mixed',
                  purity_karat: r.purity || '',
                  gross_weight_g: r.gross_weight_g || 0,
                  net_weight_g: r.issued_gold_g || 0,
                  total_stone_weight_cts: r.issued_diamond_cts || 0,
                  mrp: r.actual_cost || 0,
                  status: r.status,
                  warehouse_id: r.origin_warehouse_id,
                  image_url: r.condition_photo_url || '',
                }))
              );
            }
            if (!data || data.length < chunkSize) hasMoreRows = false;
            else start += chunkSize;
          } else {
            let q = supabase.from('inventory_items').select(selectCols);
            q = buildServerQuery(q, activeTab);
            q = q.order('created_at', { ascending: false }).range(start, start + chunkSize - 1);

            const { data, error } = await q;
            if (error) throw error;

            if (data && data.length > 0) rowsToExport.push(...data);
            if (!data || data.length < chunkSize) hasMoreRows = false;
            else start += chunkSize;
          }

          toast.loading(
            `Fetching vault records (${rowsToExport.length.toLocaleString()} / ${totalExpected.toLocaleString()})...`,
            { id: toastId }
          );
        }
      }

      if (rowsToExport.length === 0) {
        toast.dismiss(toastId);
        return toast.error("No records found to export.");
      }

      toast.loading(`Generating Excel (.xls) with photos for ${rowsToExport.length.toLocaleString()} items...`, {
        id: toastId,
      });

      const escapeHtml = (val: any) =>
        String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');

      const resolveWarehouse = (wId: string) =>
        warehouses.find((w: any) => w.id === wId)?.name || 'Unknown Vault';

      const tableRows = rowsToExport
        .map((item) => {
          const { aggWt } = getStoneTotals(item);
          const diaSpecs = [item.diamond_shape, item.diamond_color, item.diamond_clarity]
            .filter(Boolean)
            .join(' / ');
          const photoUrl = item.image_url || '';

          const imgCell = photoUrl
            ? `<img src="${escapeHtml(photoUrl)}" width="64" height="64" style="object-fit:contain;" />`
            : 'No Photo';

          return `
            <tr style="height:74px;">
              <td style="width:76px;height:74px;text-align:center;vertical-align:middle;">${imgCell}</td>
              <td style="mso-number-format:'\\@';font-weight:bold;">${escapeHtml(item.barcode)}</td>
              <td style="mso-number-format:'\\@';">${escapeHtml(item.sku_reference || '')}</td>
              <td>${escapeHtml(item.item_category || '')}</td>
              <td>${escapeHtml(item.item_size || '')}</td>
              <td>${escapeHtml(item.metal_type || '')}</td>
              <td>${escapeHtml(item.purity_karat || '')}</td>
              <td style="text-align:right;">${Number(item.gross_weight_g || 0).toFixed(3)}</td>
              <td style="text-align:right;">${Number(item.net_weight_g || 0).toFixed(3)}</td>
              <td style="text-align:right;">${Number(aggWt || 0).toFixed(2)}</td>
              <td>${escapeHtml(diaSpecs)}</td>
              <td style="mso-number-format:'\\@';">${escapeHtml(item.huid_code || '')}</td>
              <td style="text-align:right;">${item.mrp ?? ''}</td>
              <td>${escapeHtml(item.status || '')}</td>
              <td>${escapeHtml(resolveWarehouse(item.warehouse_id))}</td>
              <td>${escapeHtml(photoUrl)}</td>
            </tr>
          `;
        })
        .join('');

      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office"
              xmlns:x="urn:schemas-microsoft-com:office:excel"
              xmlns="http://www.w3.org/TR/REC-html40">
          <head>
            <meta charset="UTF-8" />
            <style>
              table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; }
              th { background-color: #f1f5f9; font-weight: bold; border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
              td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: middle; }
            </style>
          </head>
          <body>
            <table>
              <thead>
                <tr>
                  <th style="width:76px;text-align:center;">Photo</th>
                  <th>Barcode</th>
                  <th>SKU Reference</th>
                  <th>Category</th>
                  <th>Size</th>
                  <th>Metal</th>
                  <th>Purity</th>
                  <th>Gross Wt (g)</th>
                  <th>Net Wt (g)</th>
                  <th>Stone Wt (cts)</th>
                  <th>Diamond Specs</th>
                  <th>HUID</th>
                  <th>MRP (INR)</th>
                  <th>Status</th>
                  <th>Location</th>
                  <th>Photo URL</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
          </body>
        </html>
      `;

      const blob = new Blob(['\uFEFF' + excelHtml], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStamp = new Date().toISOString().split('T')[0];
      link.href = url;
      link.download = `SKU_Map_${activeTab}_${exportMode}_${dateStamp}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(`Exported ${rowsToExport.length.toLocaleString()} items to Excel (.xls) with photos!`, {
        id: toastId,
      });
    } catch (err: any) {
      toast.error(`Export failed: ${err.message}`, { id: toastId });
    } finally {
      setIsExportingCsv(false);
    }
  };
  
  const toggleArrayItem = (arr: string[], setArr: any, item: string) => {
    if (arr.includes(item)) setArr(arr.filter((i: string) => i !== item));
    else setArr([...arr, item]);
  }

  const clearAllFilters = () => {
    setFilterCategory([]); setFilterPurity([]); setFilterStatus([]);setFilterClarity([]);
    setFilterSolitaire('all'); setFilterDiaWt('all');
    setFilterOrderItem('all'); // ✨ Add this line
    setIsPriceFilterActive(false); setPriceRange([0, maxCatalogPrice]); 
    setSearchTerm(""); setDebouncedSearch("");
    setActiveTab("active");
  }

  const handleSaveMrp = async (id: string) => { 
    if (!canEdit) return toast.error("Unauthorized to edit prices");
    const item = itemCache[id] || items.find(i => i.id === id); 
    if (!item) return;

    const newMrp = editingMrpVal ? Number(editingMrpVal) : null;

    if (item._type === 'repair') {
      const { error } = await supabase.from('repair_tickets').update({ actual_cost: newMrp }).eq('id', id);
      if (error) return toast.error('Failed to update repair cost');
    } else {
      const { error } = await supabase.from('inventory_items').update({ mrp: newMrp }).eq('id', id);
      if (error) return toast.error('Failed to update price');
    }
    
    logInventoryAction('PRICE_EDIT', id, `Updated MRP to ₹${newMrp}`, item._type);

    setItemCache(prev => ({ ...prev, [id]: { ...prev[id], mrp: newMrp }}));
    setItems(items.map(i => i.id === id ? { ...i, mrp: newMrp } : i))
    setEditingId(null)
    toast.success('Price updated')
  }

  const handleStatusChange = async (item: InventoryItem, newStatus: string) => {
    if (!canChangeStatus) return toast.error("Unauthorized: Only Managers and Owners can change item status.");
    
    const { error } = await supabase
      .from('inventory_items')
      .update({ 
        status: newStatus, 
        last_status_change_at: new Date().toISOString() 
      })
      .eq('id', item.id);
  
    if (error) return toast.error('Failed to update status');

    logInventoryAction('STATUS_CHANGE', item.id, `Changed status to ${newStatus.replace(/_/g, ' ')}`, item._type);
  
    setItemCache(prev => ({ 
      ...prev, 
      [item.id]: { ...prev[item.id], status: newStatus, last_status_change_at: new Date().toISOString() } 
    }));
    setItems(prev => {
      const idx = prev.findIndex(i => i.id === item.id);
      if (idx === -1) return prev;
      const copy = [...prev];
      copy[idx] = { ...copy[idx], status: newStatus, last_status_change_at: new Date().toISOString() };
      return copy;
    });
    if (viewItem?.id === item.id) {
      setViewItem(v => v ? { ...v, status: newStatus } : v);
    }
    toast.success(`Status updated to "${newStatus.replace(/_/g, ' ')}"`);
  };

  const handleOpenFullEdit = (item: InventoryItem) => {
    if (!canEdit) return toast.error("Unauthorized to edit master details.");
    setFullEditItem(item);
    
    setFullEditForm({
      sku_reference: item.sku_reference || '',
      item_category: item.item_category || '',
      item_size: item.item_size || '',
      huid_code: item.huid_code || '',
      hsn_code: item.hsn_code || '',
      label_1: item.label_1 || '',
      label_2: item.label_2 || '',
      remarks: item.remarks || '',

      metal_type: item.metal_type || 'Gold',
      purity_karat: item.purity_karat || '22K',
      purity_percent: item.purity_percent?.toString() || '91.6',
      metal_color: item.metal_color || '',

      gross_weight_g: item.gross_weight_g?.toString() || '0',
      net_weight_g: item.net_weight_g?.toString() || '0',
      cost_price: item.cost_price?.toString() || '0',
      mrp: item.mrp?.toString() || '0',

      total_stone_weight_cts: item.total_stone_weight_cts?.toString() || '0',
      total_stone_pieces: item.total_stone_pieces?.toString() || '0',
      solitaire_weight_cts: item.solitaire_weight_cts?.toString() || '0',
      solitaire_pieces: item.solitaire_pieces?.toString() || '0',
      melee_weight_cts: item.melee_weight_cts?.toString() || '0',
      melee_pieces: item.melee_pieces?.toString() || '0',

      diamond_shape: item.diamond_shape || '',
      diamond_color: item.diamond_color || '',
      diamond_clarity: item.diamond_clarity || '',

      is_sp_item: item.is_sp_item || false,
      reason: ''
    });
  }

  const handleSaveFullEdit = async () => {
    if (!fullEditItem || !appUser) return;
    if (!fullEditForm.reason.trim()) return toast.error("Audit reason is required.");

    setIsSavingFullEdit(true);

    try {
      const payload: any = {
        sku_reference: fullEditForm.sku_reference?.trim() || null,
        item_category: fullEditForm.item_category,
        item_size: fullEditForm.item_size,
        huid_code: fullEditForm.huid_code?.trim() || null,
        hsn_code: fullEditForm.hsn_code?.trim() || null,
        
        label_1: fullEditForm.label_1,
        label_2: fullEditForm.label_2,
        remarks: fullEditForm.remarks,
        metal_type: fullEditForm.metal_type,
        purity_karat: fullEditForm.purity_karat,
        purity_percent: Number(fullEditForm.purity_percent) || 0,
        metal_color: fullEditForm.metal_color,
        gross_weight_g: Number(fullEditForm.gross_weight_g) || 0,
        net_weight_g: Number(fullEditForm.net_weight_g) || 0,
        cost_price: Number(fullEditForm.cost_price) || 0,
        mrp: Number(fullEditForm.mrp) || null,
        total_stone_weight_cts: Number(fullEditForm.total_stone_weight_cts) || 0,
        total_stone_pieces: Number(fullEditForm.total_stone_pieces) || 0,
        solitaire_weight_cts: Number(fullEditForm.solitaire_weight_cts) || 0,
        solitaire_pieces: Number(fullEditForm.solitaire_pieces) || 0,
        melee_weight_cts: Number(fullEditForm.melee_weight_cts) || 0,
        melee_pieces: Number(fullEditForm.melee_pieces) || 0,
        diamond_shape: fullEditForm.diamond_shape,
        diamond_color: fullEditForm.diamond_color,
        diamond_clarity: fullEditForm.diamond_clarity,
        is_sp_item: Boolean(fullEditForm.is_sp_item), 
        updated_by: appUser.user_id || appUser.id
      };

      let diffs = [];
      if (Number(fullEditItem.mrp) !== payload.mrp) diffs.push(`MRP: ${fullEditItem.mrp} -> ${payload.mrp}`);
      if (Number(fullEditItem.gross_weight_g) !== payload.gross_weight_g) diffs.push(`Gross: ${fullEditItem.gross_weight_g}g -> ${payload.gross_weight_g}g`);
      if (Number(fullEditItem.net_weight_g) !== payload.net_weight_g) diffs.push(`Net: ${fullEditItem.net_weight_g}g -> ${payload.net_weight_g}g`);
      if (Boolean(fullEditItem.is_sp_item) !== payload.is_sp_item) diffs.push(`SP Status: ${fullEditItem.is_sp_item} -> ${payload.is_sp_item}`); 
      
      const newLogEntry: AuditLogEntry = {
        timestamp: new Date().toISOString(),
        user_name: appUser.full_name || 'System User',
        reason: fullEditForm.reason.trim(),
        changes: diffs.length > 0 ? diffs.join(' | ') : 'Comprehensive Details Update'
      };

      const currentHistory = Array.isArray(fullEditItem.audit_history) ? fullEditItem.audit_history : [];
      payload.audit_history = [newLogEntry, ...currentHistory];

      if (fullEditItem._type === 'repair') {
         toast.error("Full editing for repairs is not supported in this view.");
         setIsSavingFullEdit(false);
         return;
      }

      const { error } = await supabase.from('inventory_items').update(payload).eq('id', fullEditItem.id);
      if (error) {
        if (error.code === '23505' || error.message.includes('unique constraint')) {
           throw new Error(`The HUID Code "${payload.huid_code}" is already assigned to another item in your vault. HUIDs must be unique.`);
        }
        throw error;
      }

      const updatedItem = { ...fullEditItem, ...payload };
      setItemCache(prev => ({ ...prev, [fullEditItem.id]: updatedItem }));
      setItems(items.map(i => i.id === fullEditItem.id ? updatedItem : i));

      toast.success("Master Details & Audit Log updated successfully");
      setFullEditItem(null);
    } catch (e: any) {
      toast.error(e.message || "Failed to update item details");
    } finally {
      setIsSavingFullEdit(false);
    }
  }
  
  const handleOpenCalc = () => {
    if (!canEdit) return toast.error("Unauthorized to use bulk calculator");
    
    const selectedItems = selectedIds.map(id => itemCache[id]).filter(i => i && i._type === 'inventory')
    if (selectedItems.length === 0) return toast.error("No valid items selected.", { description: "Repairs cannot be bulk-calculated. Select standard inventory." })

    const uniqueKarats = Array.from(new Set(selectedItems.map(i => i.purity_karat || '24K')))
    const initialRates: Record<string, number> = {}
    uniqueKarats.forEach(k => {
      const kNum = parseInt(k.replace(/\D/g, '')) || 24
      initialRates[k] = Math.round(base24kRate * (kNum / 24))
    })
    setGoldRates(initialRates)

    const rawClarities = selectedItems.map(i => i.diamond_clarity);
    const uniqueClarities = Array.from(new Set(
      rawClarities.map(c => (c ? c.trim().toUpperCase() : 'DEFAULT'))
    ));
    
    const initialDiamondRates: Record<string, number> = {}
    uniqueClarities.forEach(clarity => {
      initialDiamondRates[clarity] = calcParams.diamondRatePerCt 
    })
    setDiamondRates(initialDiamondRates)

    setCalcStep('params')
    setCalcModalOpen(true)
  }
  
  const handleGeneratePreview = () => {
    const selectedItems = selectedIds.map(id => itemCache[id]).filter(i => i && i._type === 'inventory')
    const previews = selectedItems.map(item => {
      const k = item.purity_karat || '24K'
      const gRate = goldRates[k] || 0
      const goldCost = (item.net_weight_g || 0) * gRate
      
      const dClarity = item.diamond_clarity || 'Default'
      const dRate = diamondRates[dClarity] || calcParams.diamondRatePerCt
      const diamondCost = (item.total_stone_weight_cts || 0) * dRate

      const baseCost = goldCost + diamondCost
      const markupAmount = baseCost * (calcParams.markupPercent / 100)
      const subtotal = baseCost + markupAmount
      
      const exactMrp = subtotal + calcParams.flatCharge
      
      const roundTarget = calcParams.roundUpTo || 10;
      const finalMrp = Math.ceil(exactMrp / roundTarget) * roundTarget;
      
      return { ...item, newMrp: finalMrp }
    })
    setPreviewData(previews)
    setCalcStep('preview')
  }

  const handleApplyBulkMrp = async () => {
    setIsCalculating(true)
    try {
      await Promise.all(previewData.map(p => supabase.from('inventory_items').update({ mrp: p.newMrp }).eq('id', p.id)))
      
      setItems(prev => prev.map(item => {
        const update = previewData.find(px => px.id === item.id)
        if (update) {
           setItemCache(c => ({...c, [item.id]: { ...c[item.id], mrp: update.newMrp }}));
           return { ...item, mrp: update.newMrp };
        }
        return item
      }))
      
      toast.success(`Successfully applied new MRP to ${previewData.length} items.`)
      setCalcModalOpen(false)
      setSelectedIds([]) 
    } catch (e) {
      toast.error("Failed to update inventory.")
    } finally {
      setIsCalculating(false)
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, itemId: string, itemType: string) => {
    if (!canEdit) return toast.error("Unauthorized to update images");
    const file = e.target.files?.[0]
    if (!file || !appUser) return

    setIsUploadingImage(true)
    try {
      const compressionOptions = {
        maxSizeMB: 0.5,           // Maximum file size in MB (500KB)
        maxWidthOrHeight: 1024,   // Max width or height, scales down proportionally
        useWebWorker: true,       // Uses multi-threading for faster compression
      }

      const compressedFile = await imageCompression(file, compressionOptions)
      const fileExt = compressedFile.name.split('.').pop()
      const fileName = `${itemId}-${Date.now()}.${fileExt}`
      const filePath = `${appUser.company_id}/${fileName}`

      const { error: uploadError } = await supabase.storage.from('inventory-images').upload(filePath, compressedFile)
      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage.from('inventory-images').getPublicUrl(filePath)

      if (itemType === 'repair') {
        const { error: dbErr } = await supabase.from('repair_tickets').update({ condition_photo_url: publicUrl }).eq('id', itemId)
        if (dbErr) throw dbErr
      } else {
        const { error: dbErr } = await supabase.from('inventory_items').update({ image_url: publicUrl }).eq('id', itemId)
        if (dbErr) throw dbErr
      }

      setItemCache(prev => ({ ...prev, [itemId]: { ...prev[itemId], image_url: publicUrl }}));
      setItems(prev => {
        const idx = prev.findIndex(i => i.id === itemId);
        if (idx === -1) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], image_url: publicUrl };
        return copy;
      });
      if (viewItem && viewItem.id === itemId) {
        setViewItem(v => v ? { ...v, image_url: publicUrl } : v);
      }

      toast.success("Image compressed and updated successfully!")
    } catch (error: any) {
      toast.error(error.message || "Failed to upload image")
    } finally {
      setIsUploadingImage(false)
      e.target.value = '' 
    }
  }

  const handleSingleTransfer = (item: any) => {
    const fromId = item.warehouse_id || (selectedLocation !== 'ALL' ? selectedLocation : '');
    if (!fromId) {
      return toast.error("Source branch is missing for this item. Please select a branch first.");
    }
    router.push(`/transfer/new?ids=${item.id}&from=${fromId}`);
  };
  
  const handleBulkTransfer = () => {
    if (selectedIds.length === 0) return;
  
    const selectedItems = selectedIds.map(id => itemCache[id]).filter(Boolean);
    const whIds = new Set(
      selectedItems
        .map(i => i.warehouse_id || (selectedLocation !== 'ALL' ? selectedLocation : ''))
        .filter(Boolean)
    );
    if (whIds.size === 0) return toast.error("Source branch is missing for selected items.");
    if (whIds.size > 1) return toast.error("Items must be from the same warehouse.");
  
    router.push(`/transfer/new?ids=${selectedIds.join(',')}&from=${Array.from(whIds)[0]}`);
  };

  const PaginationFooter = () => {
    const totalCurrentCount = counts[activeTab as keyof typeof counts] || 0;
    return (
      <div className="bg-slate-50 border-t border-slate-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-b-2xl">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Rows per page:</span>
          <Select value={pageSize.toString()} onValueChange={(val) => setPageSize(Number(val))}>
            <SelectTrigger className="h-8 w-[80px] text-xs bg-white font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
              <SelectItem value="200">200</SelectItem>
              <SelectItem value="500">500</SelectItem>
            </SelectContent>
          </Select>
        </div>
        
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-500 font-medium">
            Showing <span className="font-bold text-slate-700">{items.length > 0 ? page * pageSize + 1 : 0}</span> to <span className="font-bold text-slate-700">{Math.min((page + 1) * pageSize, totalCurrentCount)}</span> of <span className="font-bold text-slate-700">{totalCurrentCount}</span> records
          </span>
          <div className="flex items-center gap-1.5">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => { 
                const prevPage = Math.max(0, page - 1);
                setPage(prevPage); 
                fetchPage(prevPage); 
              }} 
              disabled={page === 0 || loading} 
              className="h-8 px-3 text-xs bg-white text-slate-600"
            >
              <ChevronLeft className="w-4 h-4 mr-1"/> Prev
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => { 
                const nextPage = page + 1;
                setPage(nextPage); 
                fetchPage(nextPage); 
              }} 
              disabled={(page + 1) * pageSize >= totalCurrentCount || loading} 
              className="h-8 px-3 text-xs bg-white text-slate-600"
            >
              Next <ChevronRight className="w-4 h-4 ml-1"/>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const getWarehouseName = (wId: string) => warehouses.find((w: any) => w.id === wId)?.name || 'Unknown Vault'

  return (
    <div className="flex flex-col min-h-screen bg-[#fafafa] font-sans selection:bg-indigo-100 pb-20">
      
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes geminiGlow { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
        .gemini-bg { background: linear-gradient(90deg, #4285F4, #9b72cb, #d96570, #4285F4); background-size: 300% 100%; animation: geminiGlow 6s linear infinite; }
      `}} />

      {/* HEADER */}
      <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center sticky top-0 z-40 shadow-sm box-border">
        <div className="w-full max-w-7xl mx-auto flex justify-between items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center rounded text-xs shadow-sm">
              <Package className="w-3.5 h-3.5" />
            </div>
            <h1 className="text-sm font-semibold text-slate-900 tracking-tight leading-none hidden sm:block">Vault Inventory</h1>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && (
              <>
                <Link href="/inventory/import-manual">
                  <Button variant="outline" size="sm" className="h-8 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border-slate-200 shadow-sm hidden md:flex">
                    <Upload className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                    Import Manual
                  </Button>
                </Link>
                <Link href="/transfer/direct">
                  <Button size="sm" className="h-8 px-3 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 shadow-sm hidden md:flex">
                    <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
                    Direct Transfer
                  </Button>
                </Link>
                <Link href="/triage">
                  <Button size="sm" className="h-8 px-3 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 shadow-sm hidden md:flex">
                    <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
                    Returns & Buybacks items
                  </Button>
                </Link>
                <div className="w-px h-4 bg-slate-200 mx-1 hidden md:block" />
              </>
            )}

{activeTab !== 'gifting' && activeTab !== 'packaging' && (
              <Button
                variant="outline"
                size="sm"
                disabled={isExportingCsv}
                onClick={() => handleExportCsv('filtered')}
                className="h-8 px-3 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200 shadow-sm"
              >
                {isExportingCsv ? (
                  <Loader2 className="w-3.5 h-3.5 sm:mr-1.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5 sm:mr-1.5" />
                )}
                <span className="hidden sm:inline">
                  Export CSV ({counts[activeTab as keyof typeof counts] || 0})
                </span>
              </Button>
            )}

            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100" onClick={() => fetchPage(0)}>
              <RefreshCw className={`h-3.5 w-3.5 sm:mr-1.5 ${loading ? 'animate-spin text-indigo-500' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="p-4 md:p-6 max-w-7xl w-full mx-auto space-y-6 animate-in fade-in duration-300">
        
        {/* GEMINI SEARCH & SMART FILTERS */}
        <div className="flex flex-col gap-4 w-full">
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 w-full">
            
            <div className="relative w-full max-w-2xl group">
              <div className="absolute -inset-[2px] rounded-full bg-gradient-to-r from-[#4285F4] via-[#9b72cb] to-[#d96570] blur-md opacity-0 group-focus-within:opacity-20 transition-opacity duration-500"></div>
              
              <div className="relative flex items-center bg-white rounded-full ring-1 ring-slate-200 shadow-sm p-1.5 z-10 transition-all focus-within:ring-0 focus-within:border-transparent">
                <div className="pl-3 pr-2 text-indigo-500">
                  <Sparkles className="w-5 h-5" />
                </div>
                <Input 
                  placeholder="Ask Vault... (e.g. 'show me rings from 5000 to 30000 in Andheri')" 
                  className="flex-1 h-10 border-0 outline-none ring-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent text-[15px] font-medium placeholder:text-slate-400"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                />
                <div className="pr-2 flex items-center gap-2">
                  {searchTerm && (
                    <div 
                      className="p-1.5 text-slate-400 hover:text-rose-500 bg-slate-50 hover:bg-rose-50 rounded-full cursor-pointer transition-colors"
                      onClick={() => {
                        setSearchTerm('');
                        setDebouncedSearch('');
                      }}
                      title="Clear Search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </div>
                  )}

                  <Mic className="w-4 h-4 cursor-pointer text-slate-400 hover:text-indigo-500 transition-colors mx-1" />
                  
                  <Button size="sm" variant="ghost" className="h-8 rounded-full text-indigo-600 bg-indigo-50 font-bold px-3 hidden sm:block hover:bg-indigo-100" onClick={executeSmartSearch}>
                    Search
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end w-full md:w-auto shrink-0 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
              <Select value={selectedLocation} onValueChange={setSelectedLocation} disabled={isLocked}>
                <SelectTrigger className="h-10 border-none bg-slate-50 hover:bg-slate-100 transition-colors rounded-xl shadow-none text-xs font-bold text-slate-700 w-full md:w-[220px] focus:ring-0">
                  <Store className="w-4 h-4 mr-2 text-indigo-500" />
                  <SelectValue placeholder="Select Location..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl border-slate-200 shadow-xl">
                  {isHQ && <SelectItem value="ALL" className="text-xs font-bold text-indigo-600">All Branches (Global)</SelectItem>}
                  {warehouses.map(w => <SelectItem key={w.id} value={w.id} className="text-xs font-medium">{w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative z-20">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mr-2 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5" /> Filter By:
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'cat' ? null : 'cat')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterCategory.length > 0 || openDropdown === 'cat' ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Category {filterCategory.length > 0 && <span className="ml-1.5 bg-indigo-600 text-white rounded-full px-1.5 py-0.5 text-[9px]">{filterCategory.length}</span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'cat' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 max-h-64 overflow-y-auto animate-in fade-in slide-in-from-top-2">
                    {uniqueCategories.length === 0 ? <p className="text-xs text-slate-400 p-2 text-center">No categories found</p> : uniqueCategories.map(c => (
                      <label key={c} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <Checkbox checked={filterCategory.includes(c)} onCheckedChange={() => toggleArrayItem(filterCategory, setFilterCategory, c)} className="rounded border-slate-300 data-[state=checked]:bg-indigo-600" />
                        <span className="text-xs font-medium text-slate-700">{c}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'pur' ? null : 'pur')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterPurity.length > 0 || openDropdown === 'pur' ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Purity {filterPurity.length > 0 && <span className="ml-1.5 bg-amber-500 text-white rounded-full px-1.5 py-0.5 text-[9px]">{filterPurity.length}</span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'pur' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 max-h-64 overflow-y-auto animate-in fade-in slide-in-from-top-2">
                    {uniquePurities.map(p => (
                      <label key={p} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <Checkbox checked={filterPurity.includes(p)} onCheckedChange={() => toggleArrayItem(filterPurity, setFilterPurity, p)} className="rounded border-slate-300 data-[state=checked]:bg-amber-500" />
                        <span className="text-xs font-medium text-slate-700">{p}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'stat' ? null : 'stat')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterStatus.length > 0 || openDropdown === 'stat' ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Lifecycle {filterStatus.length > 0 && <span className="ml-1.5 bg-rose-500 text-white rounded-full px-1.5 py-0.5 text-[9px]">{filterStatus.length}</span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'stat' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 animate-in fade-in slide-in-from-top-2">
                    {[
                      { id: 'in_stock', label: 'Available (In Stock)' },
                      { id: 'transit', label: 'In Transit' },
                      { id: 'sold', label: 'Sold / Delivered' }
                    ].map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <Checkbox checked={filterStatus.includes(s.id)} onCheckedChange={() => toggleArrayItem(filterStatus, setFilterStatus, s.id)} className="rounded border-slate-300 data-[state=checked]:bg-rose-500" />
                        <span className="text-xs font-medium text-slate-700">{s.label}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'clarity' ? null : 'clarity')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterClarity.length > 0 || openDropdown === 'clarity' ? "bg-cyan-50 text-cyan-700 border-cyan-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Clarity {filterClarity.length > 0 && <span className="ml-1.5 bg-cyan-500 text-white rounded-full px-1.5 py-0.5 text-[9px]">{filterClarity.length}</span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'clarity' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 max-h-64 overflow-y-auto animate-in fade-in slide-in-from-top-2">
                    {uniqueClaritiesFilter.map(c => (
                      <label key={c} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <Checkbox checked={filterClarity.includes(c)} onCheckedChange={() => toggleArrayItem(filterClarity, setFilterClarity, c)} className="rounded border-slate-300 data-[state=checked]:bg-cyan-500" />
                        <span className="text-xs font-medium text-slate-700">{c}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'solitaire' ? null : 'solitaire')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterSolitaire !== 'all' || openDropdown === 'solitaire' ? "bg-purple-50 text-purple-700 border-purple-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Solitaire {filterSolitaire !== 'all' && <span className="ml-1.5 w-2 h-2 rounded-full bg-purple-500 block"></span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'solitaire' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 animate-in fade-in slide-in-from-top-2">
                    {[
                      { id: 'all', label: 'All Items' },
                      { id: 'has_solitaire', label: 'Has Solitaire' },
                      { id: 'no_solitaire', label: 'No Solitaire' }
                    ].map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <input type="radio" checked={filterSolitaire === s.id} onChange={() => { setFilterSolitaire(s.id); setOpenDropdown(null); }} className="rounded-full border-slate-300 text-purple-600 focus:ring-purple-600" />
                        <span className="text-xs font-medium text-slate-700">{s.label}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'diawt' ? null : 'diawt')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterDiaWt !== 'all' || openDropdown === 'diawt' ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Dia Wt {filterDiaWt !== 'all' && <span className="ml-1.5 w-2 h-2 rounded-full bg-blue-500 block"></span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'diawt' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 animate-in fade-in slide-in-from-top-2">
                    {[
                      { id: 'all', label: 'All Weights' },
                      { id: 'below_0.20', label: 'Below 0.20 cts' },
                      { id: 'above_0.20', label: '0.20 cts & Above' }
                    ].map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <input type="radio" checked={filterDiaWt === s.id} onChange={() => { setFilterDiaWt(s.id); setOpenDropdown(null); }} className="rounded-full border-slate-300 text-blue-600 focus:ring-blue-600" />
                        <span className="text-xs font-medium text-slate-700">{s.label}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'price' ? null : 'price')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", isPriceFilterActive || openDropdown === 'price' ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Price Range {isPriceFilterActive && <span className="ml-1.5 w-2 h-2 rounded-full bg-emerald-500 block"></span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'price' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-[320px] bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-5 animate-in fade-in slide-in-from-top-2">
                    <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1 mb-4">
                      <IndianRupee className="w-3 h-3"/> Drag to set range
                    </Label>
                    <div className="flex items-center gap-3 mb-5">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                        <Input type="number" className="h-9 pl-6 text-xs font-mono font-bold bg-slate-50 border-slate-200 rounded-lg" value={priceRange[0]} onChange={e => { setPriceRange([Number(e.target.value), priceRange[1]]); setIsPriceFilterActive(true); }} />
                      </div>
                      <span className="text-slate-300 font-black">-</span>
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                        <Input type="number" className="h-9 pl-6 text-xs font-mono font-bold bg-slate-50 border-slate-200 rounded-lg" value={priceRange[1]} onChange={e => { setPriceRange([priceRange[0], Number(e.target.value)]); setIsPriceFilterActive(true); }} />
                      </div>
                    </div>
                    <Slider min={0} max={maxCatalogPrice} step={1000} value={priceRange} onValueChange={(val) => { setPriceRange(val); setIsPriceFilterActive(true); }} className="mt-2 mb-2" />
                    <div className="flex justify-end mt-4">
                      <Button size="sm" variant="ghost" onClick={() => { setIsPriceFilterActive(false); setPriceRange([0, maxCatalogPrice]); setOpenDropdown(null); }} className="h-8 text-[11px] font-bold text-slate-500 hover:text-slate-900">Clear</Button>
                      <Button size="sm" onClick={() => setOpenDropdown(null)} className="h-8 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg ml-2">Apply Range</Button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <Button variant="outline" size="sm" onClick={() => setOpenDropdown(openDropdown === 'orderItem' ? null : 'orderItem')} className={cn("h-8 rounded-full text-xs font-semibold border-slate-200 transition-colors", filterOrderItem !== 'all' || openDropdown === 'orderItem' ? "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200" : "bg-white text-slate-600 hover:bg-slate-50")}>
                Order Items {filterOrderItem !== 'all' && <span className="ml-1.5 w-2 h-2 rounded-full bg-fuchsia-500 block"></span>} <ChevronDown className="w-3 h-3 ml-1.5 opacity-50" />
              </Button>
              {openDropdown === 'orderItem' && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)}></div>
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-100 z-50 p-2 animate-in fade-in slide-in-from-top-2">
                    {[
                      { id: 'all', label: 'All Items' },
                      { id: 'order_only', label: 'Custom Order Items Only' },
                      { id: 'stock_only', label: 'Regular Stock Only' }
                    ].map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                        <input type="radio" checked={filterOrderItem === s.id} onChange={() => { setFilterOrderItem(s.id as any); setOpenDropdown(null); }} className="rounded-full border-slate-300 text-fuchsia-600 focus:ring-fuchsia-600" />
                        <span className="text-xs font-medium text-slate-700">{s.label}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>

            {(filterCategory.length > 0 || filterPurity.length > 0 || filterStatus.length > 0 || isPriceFilterActive || debouncedSearch || filterSolitaire !== 'all' || filterDiaWt !== 'all') && (
              <Button variant="ghost" size="sm" onClick={clearAllFilters} className="h-8 rounded-full text-xs font-bold text-slate-400 hover:text-red-600 hover:bg-red-50 ml-auto transition-colors z-10">
                Clear All
              </Button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {filterCategory.map(c => (
              <Badge key={`cat-${c}`} className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none">
                {c} <X className="w-3 h-3 cursor-pointer hover:text-indigo-900" onClick={() => toggleArrayItem(filterCategory, setFilterCategory, c)} />
              </Badge>
            ))}
            {filterPurity.map(p => (
              <Badge key={`pur-${p}`} className="bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none">
                {p} <X className="w-3 h-3 cursor-pointer hover:text-amber-900" onClick={() => toggleArrayItem(filterPurity, setFilterPurity, p)} />
              </Badge>
            ))}
            {filterStatus.map(s => (
              <Badge key={`stat-${s}`} className="bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none">
                {s.replace(/_/g, ' ')} <X className="w-3 h-3 cursor-pointer hover:text-rose-900" onClick={() => toggleArrayItem(filterStatus, setFilterStatus, s)} />
              </Badge>
            ))}
            {filterSolitaire !== 'all' && (
              <Badge className="bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none">
                {filterSolitaire === 'has_solitaire' ? 'Has Solitaire' : 'No Solitaire'} <X className="w-3 h-3 cursor-pointer hover:text-purple-900" onClick={() => setFilterSolitaire('all')} />
              </Badge>
            )}
            {filterDiaWt !== 'all' && (
              <Badge className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none font-mono">
                {filterDiaWt === 'below_0.20' ? '< 0.20 cts' : '≥ 0.20 cts'} <X className="w-3 h-3 cursor-pointer hover:text-blue-900" onClick={() => setFilterDiaWt('all')} />
              </Badge>
            )}
            {isPriceFilterActive && (
              <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-100 rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-none font-mono">
                ₹{priceRange[0].toLocaleString()} - ₹{priceRange[1].toLocaleString()} 
                <X className="w-3 h-3 cursor-pointer hover:text-emerald-900" onClick={() => { setIsPriceFilterActive(false); setPriceRange([0, maxCatalogPrice]); }} />
              </Badge>
            )}
          </div>

        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4 w-full">
          <div className="w-full overflow-x-auto no-scrollbar pb-2">
            <TabsList className="bg-transparent border-b border-slate-200 rounded-none h-11 w-max justify-start p-0 gap-6 mb-2">
              <TabsTrigger value="active" className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                Live Stock <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.active}</Badge>
              </TabsTrigger>
              <TabsTrigger value="exchange" className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                Exchanges <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.exchange}</Badge>
              </TabsTrigger>
              <TabsTrigger value="buyback" className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                Returns & Buybacks <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.buyback}</Badge>
              </TabsTrigger>
              <TabsTrigger value="repair" className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:text-indigo-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                Repairs <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.repair}</Badge>
              </TabsTrigger>
              
              <TabsTrigger value="sp_items" className="rounded-none border-b-2 border-transparent data-[state=active]:border-fuchsia-600 data-[state=active]:text-fuchsia-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                SP Items <Badge className="ml-1.5 bg-fuchsia-50 text-fuchsia-700 shadow-none px-1.5">{counts.sp_items}</Badge>
              </TabsTrigger>

              <TabsTrigger value="others" className="rounded-none border-b-2 border-transparent data-[state=active]:border-amber-600 data-[state=active]:text-amber-600 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-500 transition-all hover:text-slate-800">
                Other Statuses <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.others}</Badge>
              </TabsTrigger>
              <TabsTrigger value="sold" className="rounded-none border-b-2 border-transparent data-[state=active]:border-slate-800 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-600 data-[state=active]:text-slate-800 transition-all">
                Sold / Archive <Badge className="ml-1.5 bg-slate-100 text-slate-600 shadow-none px-1.5">{counts.sold}</Badge>
              </TabsTrigger>
              
              <TabsTrigger value="gifting" className="rounded-none border-b-2 border-transparent data-[state=active]:border-rose-500 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-rose-600 data-[state=active]:text-rose-600 transition-all">
                Gifting Items <Badge className="ml-1.5 bg-rose-50 text-rose-600 shadow-none px-1.5">{counts.gifting}</Badge>
              </TabsTrigger>
              
              <TabsTrigger value="packaging" className="rounded-none border-b-2 border-transparent data-[state=active]:border-cyan-500 data-[state=active]:bg-transparent shadow-none h-full px-1 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-cyan-600 data-[state=active]:text-cyan-600 transition-all">
                Packaging <Badge className="ml-1.5 bg-cyan-50 text-cyan-600 shadow-none px-1.5">{counts.packaging}</Badge>
              </TabsTrigger>
            </TabsList>
          </div>

          {['active', 'exchange', 'buyback', 'repair', 'sp_items', 'others', 'sold'].map(tab => (
             <TabsContent key={tab} value={tab}>
               <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden min-h-[400px] relative">
                  {loading && <GeminiLoader />}
                  <InventoryTable 
                    data={items} 
                    warehouses={warehouses} 
                    isSoldTab={activeTab === 'sold'} 
                    selectedIds={activeTab === 'sold' ? [] : selectedIds} 
                    setSelectedIds={activeTab === 'sold' ? () => {} : setSelectedIds} 
                    editingMrpId={editingMrpId} 
                    setEditingId={setEditingId} 
                    editingMrpVal={editingMrpVal} 
                    setEditingMrpVal={setEditingMrpVal} 
                    handleSaveMrp={handleSaveMrp} 
                    handleStatusChange={handleStatusChange}
                    handleOpenFullEdit={handleOpenFullEdit} 
                    handleSingleTransfer={handleSingleTransfer} 
                    setViewItem={(item: any) => setViewItem(item)} 
                    canEdit={canEdit}
                    canChangeStatus={canChangeStatus}
                  />
                  <PaginationFooter />
               </div>
             </TabsContent>
          ))}

          {/* GIFTING TAB CONTENT */}
          <TabsContent value="gifting">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden min-h-[400px] relative flex flex-col">
              {loading && <GeminiLoader />}
              <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Gift className="w-4 h-4 text-rose-500" /> Promotional Gifting Inventory
                </h2>
                {canEdit && (
                  <Button onClick={() => setIsAddGiftModalOpen(true)} size="sm" className="h-8 bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold">
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Stock
                  </Button>
                )}
              </div>
              <div className="p-4 flex-1 overflow-auto custom-scrollbar">
                {giftingItems.length === 0 && !loading ? (
                  <div className="text-center py-12 text-slate-400 text-sm font-medium">No gifting items found.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {giftingItems.map(gift => (
                      <div key={gift.id} className={cn("border rounded-xl p-4 shadow-sm bg-white flex flex-col gap-2 transition-all", selectedIds.includes(gift.id) ? "border-indigo-500 ring-2 ring-indigo-500 bg-indigo-50/10" : "border-slate-200")}>
                        <div className="flex justify-between items-start">
                          <div className="flex items-start gap-2">
                             <Checkbox 
                               checked={selectedIds.includes(gift.id)}
                               onCheckedChange={() => setSelectedIds(prev => prev.includes(gift.id) ? prev.filter(i => i !== gift.id) : [...prev, gift.id])}
                               className="mt-0.5"
                             />
                             <h3 className="font-bold text-slate-800 text-sm leading-tight">{gift.item_name}</h3>
                          </div>
                          <Badge className="bg-emerald-50 text-emerald-700 shadow-none text-xs">{gift.stock_count} in stock</Badge>
                        </div>
                        <div className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5" />
                          {getWarehouseName(gift.warehouse_id)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Last Updated: {formatDateShort(gift.last_updated)}
                        </div>
                        {canEdit && (
                          <div className="pt-3 mt-2 border-t border-slate-100 flex justify-end gap-2">
                            <Button 
                              variant="outline" size="sm" 
                              className="h-7 text-[10px] font-bold text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                              onClick={() => {
                                setConsumableToTransfer(gift);
                                setConsumableTransferForm({ quantity: 1, to_warehouse_id: '' });
                                setIsConsumableTransferOpen(true);
                              }}
                            >
                              <Truck className="w-3 h-3 mr-1" /> Transfer
                            </Button>

                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="h-7 text-[10px] font-bold text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                              onClick={() => {
                                setManageStockItem(gift);
                                setManageStockForm({ action: 'deduct', quantity: 1, reason: '' });
                                setIsManageStockModalOpen(true);
                              }}
                            >
                              Manage Stock
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* PACKAGING TAB CONTENT */}
          <TabsContent value="packaging">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden min-h-[400px] relative flex flex-col">
              {loading && <GeminiLoader />}
              <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Box className="w-4 h-4 text-cyan-500" /> Store Packaging Inventory
                </h2>
                {canEdit && (
                  <Button onClick={() => setIsAddPackagingModalOpen(true)} size="sm" className="h-8 bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold">
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Stock
                  </Button>
                )}
              </div>
              <div className="p-4 flex-1 overflow-auto custom-scrollbar">
                {packagingItems.length === 0 && !loading ? (
                  <div className="text-center py-12 text-slate-400 text-sm font-medium">No packaging items found.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {packagingItems.map(pack => (
                      <div key={pack.id} className={cn("border rounded-xl p-4 shadow-sm bg-white flex flex-col gap-2 relative overflow-hidden transition-all", selectedIds.includes(pack.id) ? "border-indigo-500 ring-2 ring-indigo-500 bg-indigo-50/10" : "border-slate-200")}>
                        {pack.stock_count <= (pack.reorder_level || 50) && (
                           <div className="absolute top-0 right-0 w-16 h-16 pointer-events-none overflow-hidden">
                             <div className="absolute top-2 -right-6 w-24 bg-rose-500 text-white text-[8px] font-bold uppercase tracking-widest text-center py-0.5 rotate-45 shadow-sm">
                               Low Stock
                             </div>
                           </div>
                        )}
                        <div className="flex justify-between items-start pr-6">
                          <div className="flex items-start gap-2">
                            <Checkbox 
                               checked={selectedIds.includes(pack.id)}
                               onCheckedChange={() => setSelectedIds(prev => prev.includes(pack.id) ? prev.filter(i => i !== pack.id) : [...prev, pack.id])}
                               className="mt-0.5"
                             />
                            <div>
                              <h3 className="font-bold text-slate-800 text-sm leading-tight">{pack.item_name}</h3>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">{pack.item_category}</p>
                            </div>
                          </div>
                          <Badge className={cn("shadow-none text-xs", pack.stock_count <= (pack.reorder_level || 50) ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700")}>
                            {pack.stock_count} left
                          </Badge>
                        </div>
                        <div className="text-xs text-slate-500 mt-2 flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5" />
                          {getWarehouseName(pack.warehouse_id)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Last Updated: {formatDateShort(pack.last_updated)}
                        </div>
                        {canEdit && (
                          <div className="pt-3 mt-2 border-t border-slate-100 flex justify-end gap-2">
                            <Button 
                              variant="outline" size="sm" 
                              className="h-7 text-[10px] font-bold text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                              onClick={() => {
                                setConsumableToTransfer(pack);
                                setConsumableTransferForm({ quantity: 1, to_warehouse_id: '' });
                                setIsConsumableTransferOpen(true);
                              }}
                            >
                              <Truck className="w-3 h-3 mr-1" /> Transfer
                            </Button>

                            <Button 
                              variant="outline" 
                              size="sm" 
                              className="h-7 text-[10px] font-bold text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                              onClick={() => {
                                setManageStockItem(pack); 
                                setManageStockForm({ action: 'deduct', quantity: 1, reason: '' });
                                setIsManageStockModalOpen(true);
                              }}
                            >
                              Manage Stock
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

        </Tabs>

        {/* FLOATING ACTION BAR */}
        {selectedIds.length > 0 && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white p-1.5 rounded-[1.25rem] shadow-2xl flex items-center gap-2 border border-slate-700/50 animate-in slide-in-from-bottom-8">
            <div className="flex items-center gap-2 pl-3 pr-4 border-r border-slate-700">
              <div className="h-7 w-7 bg-indigo-500 rounded-lg flex items-center justify-center text-[11px] font-bold shadow-inner">
                {selectedIds.length}
              </div>
              <span className="text-xs font-medium text-slate-300 whitespace-nowrap">Selected</span>
            </div>
            
            <div className="flex items-center gap-1 pr-1">
              {activeTab === 'gifting' || activeTab === 'packaging' ? (
                 <Button 
                   size="sm" 
                   onClick={() => {
                     const visibleIds = activeTab === 'gifting' ? giftingItems.map(i=>i.id) : packagingItems.map(i=>i.id);
                     setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
                   }} 
                   className="h-8 px-3 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition-none"
                 >
                   <CheckSquare className="w-3.5 h-3.5 mr-1.5" /> Select All in View
                 </Button>
              ) : (
                <Button 
                  size="sm" 
                  onClick={handleSelectAllGlobal} 
                  disabled={isFetchingGlobal || (counts[activeTab as keyof typeof counts] === items.length && items.length > 0)}
                  className="h-8 px-3 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition-none"
                >
                  {isFetchingGlobal ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Database className="w-3.5 h-3.5 mr-1.5" />}
                  Select all {counts[activeTab as keyof typeof counts] || 0} in {activeTab.toUpperCase()}
                </Button>
              )}

              {canEdit && activeTab !== 'gifting' && activeTab !== 'packaging' && (
                <>
                  <Button size="sm" onClick={handleOpenCalc} className="h-8 px-4 text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl shadow-sm transition-none whitespace-nowrap border border-emerald-400/50">
                    <Calculator className="w-3.5 h-3.5 mr-1.5" /> Calc MRP
                  </Button>
                  
                  <Button size="sm" onClick={handleBulkPrint} className="h-8 px-4 text-xs font-semibold bg-blue-500 hover:bg-blue-600 text-white rounded-xl shadow-sm transition-none whitespace-nowrap border border-blue-400/50">
                    <Printer className="w-3.5 h-3.5 mr-1.5" /> Print Tags
                  </Button>
                </>
              )}
              
              <Button size="sm" onClick={handleBulkTransfer} className="h-8 px-4 text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 rounded-xl shadow-sm transition-none whitespace-nowrap">
                <Truck className="w-3.5 h-3.5 mr-1.5" /> Bulk Transfer
              </Button>

              {activeTab !== 'gifting' && activeTab !== 'packaging' && (
                <Button
                  size="sm"
                  disabled={isExportingCsv}
                  onClick={() => handleExportCsv('selected')}
                  className="h-8 px-3.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-sm transition-none whitespace-nowrap"
                >
                  {isExportingCsv ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Export CSV
                </Button>
              )}
              
              <Button size="icon" variant="ghost" onClick={() => setSelectedIds([])} className="h-8 w-8 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl ml-1 transition-none shrink-0">
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
          
      {/* MANAGE STOCK MODAL (Add / Deduct) */}
      <Dialog open={isManageStockModalOpen} onOpenChange={setIsManageStockModalOpen}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-indigo-600" />
            Manage Stock: {manageStockItem?.item_name}
          </DialogTitle>
          <DialogDescription>
            Current Stock: <strong className="text-slate-900">{manageStockItem?.stock_count} units</strong>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleManageStock} className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Action</Label>
              <Select value={manageStockForm.action} onValueChange={(v) => setManageStockForm({...manageStockForm, action: v})}>
                <SelectTrigger className="font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="add" className="text-emerald-600 font-bold">Add (+)</SelectItem>
                  <SelectItem value="deduct" className="text-rose-600 font-bold">Deduct (-)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity</Label>
              <Input required type="number" min="1" value={manageStockForm.quantity} onChange={e => setManageStockForm({...manageStockForm, quantity: Number(e.target.value)})} />
            </div>
          </div>
          
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Audit Reason *</Label>
            <Input 
              required 
              placeholder={manageStockForm.action === 'add' ? "e.g. Received new shipment from vendor" : "e.g. Given to customer with order ORD-123"} 
              value={manageStockForm.reason} 
              onChange={e => setManageStockForm({...manageStockForm, reason: e.target.value})} 
            />
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={() => setIsManageStockModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isManagingStock} className={manageStockForm.action === 'add' ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-rose-600 hover:bg-rose-700 text-white"}>
              {isManagingStock ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />} 
              {manageStockForm.action === 'add' ? 'Confirm Addition' : 'Confirm Deduction'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    {/* CONSUMABLE PARTIAL TRANSFER MODAL */}
    <Dialog open={isConsumableTransferOpen} onOpenChange={setIsConsumableTransferOpen}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-emerald-600" />
            Transfer Stock
          </DialogTitle>
          <DialogDescription>
            Move <strong className="text-slate-900">{consumableToTransfer?.item_name}</strong> to another branch. 
            Current Stock: {consumableToTransfer?.stock_count} units.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConsumableTransfer} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity to Move</Label>
            <Input 
              required type="number" min="1" max={consumableToTransfer?.stock_count || 1} 
              value={consumableTransferForm.quantity} 
              onChange={e => setConsumableTransferForm({...consumableTransferForm, quantity: Number(e.target.value)})} 
            />
          </div>
          
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Destination Branch</Label>
            <Select required value={consumableTransferForm.to_warehouse_id} onValueChange={v => setConsumableTransferForm({...consumableTransferForm, to_warehouse_id: v})}>
              <SelectTrigger>
                <SelectValue placeholder="Select destination..." />
              </SelectTrigger>
              <SelectContent>
                {warehouses.filter(w => w.id !== consumableToTransfer?.warehouse_id).map(w => (
                  <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={() => setIsConsumableTransferOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isTransferringConsumable} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {isTransferringConsumable ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />} 
              Confirm Transfer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

      </main>

      {/* ADD GIFTING STOCK MODAL */}
      <Dialog open={isAddGiftModalOpen} onOpenChange={setIsAddGiftModalOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Add Gifting Stock</DialogTitle>
            <DialogDescription>Increase the inventory for promotional gifting items.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddGiftStock} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Name</Label>
              <Input required value={giftForm.item_name} onChange={e => setGiftForm({...giftForm, item_name: e.target.value})} placeholder="e.g. Golden Rose" />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Target Location / Warehouse</Label>
              <Select required value={giftForm.warehouse_id} onValueChange={v => setGiftForm({...giftForm, warehouse_id: v})}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity to Add</Label>
              <Input required type="number" min="1" value={giftForm.quantity} onChange={e => setGiftForm({...giftForm, quantity: Number(e.target.value)})} />
            </div>
            <DialogFooter className="mt-4">
              <Button type="button" variant="ghost" onClick={() => setIsAddGiftModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isAddingGift} className="bg-slate-900 text-white hover:bg-slate-800">
                {isAddingGift ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />} Add Stock
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* UPDATED ADD PACKAGING STOCK MODAL */}
      <Dialog open={isAddPackagingModalOpen} onOpenChange={setIsAddPackagingModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add Packaging Stock</DialogTitle>
            <DialogDescription>Increase the inventory for boxes, frames, and bags.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddPackagingStock} className="space-y-4 py-4">
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 col-span-2">
                <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Category</Label>
                <Select required value={packagingForm.item_category} onValueChange={v => {
                  setPackagingForm({...packagingForm, item_category: v})
                  if (v === 'Other') {
                    setIsCustomCategoryInput(true)
                  } else {
                    setIsCustomCategoryInput(false)
                  }
                }}>
                  <SelectTrigger className="font-semibold">
                    <SelectValue placeholder="Select Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ring Box">Ring Box</SelectItem>
                    <SelectItem value="Necklace Box">Necklace Box</SelectItem>
                    <SelectItem value="Bangle Box">Bangle Box</SelectItem>
                    <SelectItem value="Carry Bag">Carry Bag</SelectItem>
                    <SelectItem value="Frame">Frame</SelectItem>
                    <SelectItem value="Other" className="font-bold text-indigo-600">Custom / Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {isCustomCategoryInput && (
                <div className="space-y-2 col-span-2 animate-in fade-in slide-in-from-top-2">
                  <Label className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest">Custom Category Name *</Label>
                  <Input 
                    required 
                    autoFocus
                    value={packagingForm.custom_category} 
                    onChange={e => setPackagingForm({...packagingForm, custom_category: e.target.value})} 
                    placeholder="e.g. Velvet Pouch" 
                    className="border-indigo-200 bg-indigo-50/30 focus-visible:ring-indigo-500"
                  />
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Description</Label>
              <Input 
                required 
                value={packagingForm.item_name} 
                onChange={e => setPackagingForm({...packagingForm, item_name: e.target.value})} 
                placeholder="e.g. Red Velvet Premium Ring Box" 
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Warehouse</Label>
                <Select required value={packagingForm.warehouse_id} onValueChange={v => setPackagingForm({...packagingForm, warehouse_id: v})}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select..." />
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity</Label>
                <Input required type="number" min="1" value={packagingForm.quantity} onChange={e => setPackagingForm({...packagingForm, quantity: Number(e.target.value)})} />
              </div>
            </div>

            <DialogFooter className="mt-4">
              <Button type="button" variant="ghost" onClick={() => setIsAddPackagingModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isAddingPackaging} className="bg-slate-900 text-white hover:bg-slate-800">
                {isAddingPackaging ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />} Add Stock
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', zIndex: -50 }}>
        <div ref={printRef} className="print:p-0 flex flex-col gap-4">
          <style dangerouslySetInnerHTML={{__html: `
            @media print {
              .tag-page-break {
                page-break-after: always !important;
                break-after: page !important;
              }
              .tag-page-break:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }
            }
          `}} />
           {itemsToPrint.map((invItem) => (
             <div key={invItem.id} className="tag-page-break inline-block">
               <ItemTagPreview item={invItem} isPrintOnly={true} />
             </div>
           ))}
        </div>
      </div>

      {/* COMPREHENSIVE EDIT MODAL */}
      <Dialog open={!!fullEditItem} onOpenChange={(val) => !val && setFullEditItem(null)}>
      <DialogContent className="sm:max-w-[600px] w-[95vw] max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white/85 backdrop-blur-2xl border border-slate-200/50 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.3)] rounded-2xl ring-1 ring-black/5 z-50">
          <DialogHeader className="bg-slate-50 border-b border-slate-100 p-5 shrink-0">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Edit2 className="w-5 h-5 text-indigo-600" />
              Edit Master Details
            </DialogTitle>
            <DialogDescription className="text-xs mt-1">
              Adjust attributes for <strong className="text-slate-700">{fullEditItem?.barcode}</strong>. All changes are logged permanently.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="basic" className="w-full flex-1 overflow-hidden flex flex-col">
            <div className="px-5 pt-3 bg-slate-50/50 shrink-0">
              <TabsList className="grid w-full grid-cols-3 bg-slate-200/50">
                <TabsTrigger value="basic" className="text-xs">Identity & Class</TabsTrigger>
                <TabsTrigger value="metal" className="text-xs">Metal & Price</TabsTrigger>
                <TabsTrigger value="stone" className="text-xs">Stones & Specs</TabsTrigger>
              </TabsList>
            </div>

            <div className="p-5 flex-1 overflow-y-auto custom-scrollbar">
              <TabsContent value="basic" className="m-0 space-y-4">
                
                <div className="flex items-center gap-3 bg-fuchsia-50/50 border border-fuchsia-100 p-3 rounded-xl mb-4">
                   <Checkbox 
                      id="sp_item_check"
                      checked={fullEditForm.is_sp_item} 
                      onCheckedChange={(c) => setFullEditForm({...fullEditForm, is_sp_item: !!c})} 
                      className="data-[state=checked]:bg-fuchsia-600 data-[state=checked]:border-fuchsia-600"
                   />
                   <div className="grid gap-0.5">
                      <Label htmlFor="sp_item_check" className="text-xs font-bold text-fuchsia-900 cursor-pointer">Mark as Sample/Display Item (SP)</Label>
                      <p className="text-[10px] text-fuchsia-600/70">SP Items cannot be billed to customers but can be transferred.</p>
                   </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Design SKU</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.sku_reference} onChange={(e) => setFullEditForm({...fullEditForm, sku_reference: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Category</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.item_category} onChange={(e) => setFullEditForm({...fullEditForm, item_category: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Item Size</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.item_size} onChange={(e) => setFullEditForm({...fullEditForm, item_size: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">HUID Code</Label>
                    <Input className="h-9 text-xs font-semibold font-mono" value={fullEditForm.huid_code} onChange={(e) => setFullEditForm({...fullEditForm, huid_code: e.target.value})} maxLength={6} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">HSN Code</Label>
                    <Input className="h-9 text-xs font-semibold font-mono" value={fullEditForm.hsn_code} onChange={(e) => setFullEditForm({...fullEditForm, hsn_code: e.target.value})} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Custom Label 1</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.label_1} onChange={(e) => setFullEditForm({...fullEditForm, label_1: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Custom Label 2</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.label_2} onChange={(e) => setFullEditForm({...fullEditForm, label_2: e.target.value})} />
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-slate-100 pt-4">
                  <Label className="text-[10px] font-bold text-slate-500 uppercase">General Remarks</Label>
                  <Input className="h-9 text-xs font-semibold" value={fullEditForm.remarks} onChange={(e) => setFullEditForm({...fullEditForm, remarks: e.target.value})} />
                </div>
              </TabsContent>

              <TabsContent value="metal" className="m-0 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Metal Type</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.metal_type} onChange={(e) => setFullEditForm({...fullEditForm, metal_type: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Karat</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.purity_karat} onChange={(e) => setFullEditForm({...fullEditForm, purity_karat: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Purity %</Label>
                    <Input type="number" step="0.01" className="h-9 text-xs font-semibold font-mono" value={fullEditForm.purity_percent} onChange={(e) => setFullEditForm({...fullEditForm, purity_percent: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Metal Color</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.metal_color} onChange={(e) => setFullEditForm({...fullEditForm, metal_color: e.target.value})} />
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Gross Wt (g)</Label>
                    <Input type="number" step="0.001" className="h-9 text-xs font-semibold font-mono" value={fullEditForm.gross_weight_g} onChange={(e) => setFullEditForm({...fullEditForm, gross_weight_g: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-emerald-600 uppercase">Net Wt (g)</Label>
                    <Input type="number" step="0.001" className="h-9 text-xs font-semibold font-mono border-emerald-300 bg-emerald-50 text-emerald-900" value={fullEditForm.net_weight_g} onChange={(e) => setFullEditForm({...fullEditForm, net_weight_g: e.target.value})} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Cost Price (₹)</Label>
                    <Input type="number" step="0.01" className="h-9 text-xs font-semibold font-mono" value={fullEditForm.cost_price} onChange={(e) => setFullEditForm({...fullEditForm, cost_price: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-indigo-600 uppercase">Retail MRP (₹)</Label>
                    <Input type="number" step="0.01" className="h-9 text-xs font-semibold font-mono border-indigo-300 bg-indigo-50 text-indigo-900" value={fullEditForm.mrp} onChange={(e) => setFullEditForm({...fullEditForm, mrp: e.target.value})} />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="stone" className="m-0 space-y-4">
                <div className="grid grid-cols-2 gap-4 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-blue-700 uppercase">Total Stone Wt (cts)</Label>
                    <Input type="number" step="0.001" className="h-9 text-xs font-semibold font-mono border-blue-200" value={fullEditForm.total_stone_weight_cts} onChange={(e) => setFullEditForm({...fullEditForm, total_stone_weight_cts: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-blue-700 uppercase">Total Stone Pcs</Label>
                    <Input type="number" className="h-9 text-xs font-semibold font-mono border-blue-200" value={fullEditForm.total_stone_pieces} onChange={(e) => setFullEditForm({...fullEditForm, total_stone_pieces: e.target.value})} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6 pt-2">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 w-full block pb-1">Solitaire</Label>
                    <div className="flex gap-2">
                      <div className="flex-1 space-y-1.5">
                        <Label className="text-[9px] text-slate-500 uppercase">Cts</Label>
                        <Input type="number" step="0.001" className="h-8 text-xs font-mono" value={fullEditForm.solitaire_weight_cts} onChange={(e) => setFullEditForm({...fullEditForm, solitaire_weight_cts: e.target.value})} />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <Label className="text-[9px] text-slate-500 uppercase">Pcs</Label>
                        <Input type="number" className="h-8 text-xs font-mono" value={fullEditForm.solitaire_pieces} onChange={(e) => setFullEditForm({...fullEditForm, solitaire_pieces: e.target.value})} />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 w-full block pb-1">Melee / Side</Label>
                    <div className="flex gap-2">
                      <div className="flex-1 space-y-1.5">
                        <Label className="text-[9px] text-slate-500 uppercase">Cts</Label>
                        <Input type="number" step="0.001" className="h-8 text-xs font-mono" value={fullEditForm.melee_weight_cts} onChange={(e) => setFullEditForm({...fullEditForm, melee_weight_cts: e.target.value})} />
                      </div>
                      <div className="flex-1 space-y-1.5">
                        <Label className="text-[9px] text-slate-500 uppercase">Pcs</Label>
                        <Input type="number" className="h-8 text-xs font-mono" value={fullEditForm.melee_pieces} onChange={(e) => setFullEditForm({...fullEditForm, melee_pieces: e.target.value})} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Shape</Label>
                    <Input className="h-9 text-xs font-semibold" value={fullEditForm.diamond_shape} onChange={(e) => setFullEditForm({...fullEditForm, diamond_shape: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Color</Label>
                    <Input className="h-9 text-xs font-semibold uppercase" value={fullEditForm.diamond_color} onChange={(e) => setFullEditForm({...fullEditForm, diamond_color: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold text-slate-500 uppercase">Clarity</Label>
                    <Input className="h-9 text-xs font-semibold uppercase" value={fullEditForm.diamond_clarity} onChange={(e) => setFullEditForm({...fullEditForm, diamond_clarity: e.target.value})} />
                  </div>
                </div>
              </TabsContent>
            </div>
            
            <div className="p-5 pt-0 shrink-0">
              <div className="pt-3 border-t border-slate-200">
                <Label className="text-[10px] font-bold text-rose-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                  <FileText className="w-3 h-3" /> Reason for Update (Required for Audit Log)
                </Label>
                <Input 
                  className="h-10 text-sm border-rose-200 bg-rose-50/50 focus-visible:ring-rose-500"
                  placeholder="e.g., Typo in original entry, Recalculated pricing..."
                  value={fullEditForm.reason}
                  onChange={(e) => setFullEditForm({...fullEditForm, reason: e.target.value})}
                />
              </div>
            </div>
          </Tabs>

          <DialogFooter className="bg-slate-50 p-4 border-t border-slate-100 flex gap-2 shrink-0">
            <Button variant="outline" className="flex-1 rounded-xl h-11 font-bold text-slate-500 hover:text-slate-800" onClick={() => setFullEditItem(null)}>
              Cancel
            </Button>
            <Button 
              className="flex-[2] rounded-xl h-11 font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md" 
              onClick={handleSaveFullEdit}
              disabled={isSavingFullEdit || !fullEditForm.reason?.trim()}
            >
              {isSavingFullEdit ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
              Save Master Details
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* BULK MRP CALCULATOR MODAL */}
      <Dialog open={isCalcModalOpen} onOpenChange={setCalcModalOpen}>
      <DialogContent className="sm:max-w-[650px] w-[95vw] max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white/85 backdrop-blur-2xl border border-slate-200/50 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.3)] rounded-2xl ring-1 ring-black/5 z-50">
          <DialogHeader className="bg-slate-50 border-b border-slate-100 p-5">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
               <Calculator className="w-5 h-5 text-indigo-600" /> 
               Bulk MRP Calculator
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-1 leading-relaxed">
              Calculate retail prices for {selectedIds.length} selected items based on current metal rates.
            </DialogDescription>
          </DialogHeader>

          {calcStep === 'params' ? (
            <div className="space-y-5 p-5 bg-slate-50/50 flex-1 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                
                {/* Gold Section */}
                <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm max-h-[35vh] overflow-y-auto custom-scrollbar">
                  <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest sticky top-0 bg-white z-10 pb-2 block">Gold Rates (Per Gram)</Label>
                  {Object.keys(goldRates).map(k => (
                    <div key={k} className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-700">{k}</span>
                      <Input 
                        type="number" 
                        value={goldRates[k]} 
                        onChange={e => setGoldRates({...goldRates, [k]: Number(e.target.value)})}
                        className="h-9 w-28 bg-slate-50 text-right font-mono font-bold"
                      />
                    </div>
                  ))}
                </div>

                {/* Diamond Section */}
                <div className="space-y-3 bg-blue-50/30 p-4 rounded-xl border border-blue-100 shadow-sm max-h-[35vh] overflow-y-auto custom-scrollbar">
                  <Label className="text-[10px] font-bold text-blue-500 uppercase tracking-widest sticky top-0 bg-blue-50/90 backdrop-blur-sm z-10 pb-2 block">Diamond Rates (Per Ct)</Label>
                  {Object.keys(diamondRates).map(clarity => (
                    <div key={clarity} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 truncate max-w-[100px]">{clarity}</span>
                      <Input 
                        type="number" 
                        value={diamondRates[clarity]} 
                        onChange={e => setDiamondRates({...diamondRates, [clarity]: Number(e.target.value)})}
                        className="h-9 w-28 bg-white text-right border-blue-200 font-mono font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Params */}
              <div className="grid grid-cols-3 gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Markup (%)</Label>
                  <Input type="number" className="font-mono font-bold" value={calcParams.markupPercent} onChange={e => setCalcParams({...calcParams, markupPercent: Number(e.target.value)})} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Flat Add-on (₹)</Label>
                  <Input type="number" className="font-mono font-bold" value={calcParams.flatCharge} onChange={e => setCalcParams({...calcParams, flatCharge: Number(e.target.value)})} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Round Up To</Label>
                  <Select value={calcParams.roundUpTo.toString()} onValueChange={(val) => setCalcParams({...calcParams, roundUpTo: Number(val)})}>
                    <SelectTrigger className="h-10 bg-emerald-50 border-emerald-200 text-emerald-700 font-bold focus:ring-emerald-500">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">Next ₹10</SelectItem>
                      <SelectItem value="50">Next ₹50</SelectItem>
                      <SelectItem value="100">Next ₹100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button onClick={handleGeneratePreview} className="w-full h-11 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white uppercase tracking-widest text-xs shadow-md">
                Generate Preview
              </Button>
            </div>
          ) : (
            <div className="space-y-4 py-4">
              <div className="max-h-[300px] overflow-y-auto border border-slate-200 rounded-lg mx-5 custom-scrollbar">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0">
                    <TableRow>
                      <TableHead className="text-[10px] font-bold h-8">Item</TableHead>
                      <TableHead className="text-[10px] font-bold h-8 text-right">Current</TableHead>
                      <TableHead className="text-[10px] font-bold h-8 text-right text-emerald-600">New MRP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewData.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="py-2 text-xs font-mono">{p.barcode}</TableCell>
                        <TableCell className="py-2 text-xs text-right text-slate-500">{p.mrp ? `₹${p.mrp}` : '-'}</TableCell>
                        <TableCell className="py-2 text-xs text-right font-bold text-emerald-600">₹{p.newMrp}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex gap-3 px-5">
                <Button variant="outline" className="flex-1 rounded-xl h-11 text-xs font-bold text-gray-500 uppercase tracking-widest" onClick={() => setCalcStep('params')}>Back to Edit</Button>
                <Button 
                  className="flex-1 rounded-xl h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-widest" 
                  onClick={handleApplyBulkMrp}
                  disabled={isCalculating}
                >
                  {isCalculating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                  Apply to Database
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* VIEW DETAILS MODAL */}
      <Dialog open={!!viewItem} onOpenChange={(val) => !val && setViewItem(null)}>
      <DialogContent className="sm:max-w-[550px] w-[95vw] max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white/85 backdrop-blur-2xl border border-slate-200/50 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.3)] rounded-2xl ring-1 ring-black/5 z-50">
          {viewItem && (
            <>
              <DialogHeader className="bg-slate-50 p-6 border-b border-slate-100 flex flex-row items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <DialogTitle className="text-xl font-black text-slate-900 font-mono tracking-tight flex items-center gap-2">
                      {viewItem._type === 'repair' ? <Wrench className="w-5 h-5 text-amber-500" /> : <Package className="w-5 h-5 text-indigo-600" />}
                      {viewItem.barcode}
                    </DialogTitle>
                  </div>
                  
                  <div className="mt-2 flex items-center gap-3">
                    <Badge variant="outline" className="bg-white text-slate-600 border-slate-200 text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5">
                      Design SKU: {viewItem.sku_reference}
                    </Badge>
                    <span className="text-xs font-medium text-slate-500 uppercase tracking-widest">
                      {viewItem.item_category}
                    </span>
                  </div>
                </div>
                
                <div className="flex flex-col items-end gap-1.5">
                   <Badge className={cn("text-[10px] uppercase tracking-widest border", 
                      viewItem._type === 'repair' ? "bg-amber-50 text-amber-700 border-amber-200" :
                      viewItem.status === 'in_stock' ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200")}>
                     {viewItem.status.replace(/_/g, ' ')}
                   </Badge>
                   {viewItem.is_sp_item && <Badge className="bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 text-[9px] uppercase tracking-widest">SP ITEM</Badge>}
                   {viewItem.is_custom_order && <Badge className="bg-purple-100 text-purple-700 border-purple-200 text-[9px] uppercase tracking-widest">Custom: {viewItem.custom_orders?.origin?.name || 'Branch'}</Badge>}
                   {viewItem.is_repair_ticket && <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[9px] uppercase tracking-widest">Repair: {viewItem.origin_name}</Badge>}
                </div>
              </DialogHeader>
              
              <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-6">
                
                {/* Manufacturing / Karigar Details Header */}
                {(viewItem.karigars || viewItem.created_from_job_bag?.karigars) && (
                  <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 shadow-sm flex justify-between items-center">
                    <div>
                      <p className="text-[10px] font-bold text-indigo-800 uppercase tracking-widest flex items-center gap-1.5 mb-1">
                        <UserCircle className="w-3.5 h-3.5" /> Maker / Karigar
                      </p>
                      <p className="text-xs font-semibold text-slate-900">
                        {(viewItem.karigars || viewItem.created_from_job_bag?.karigars)?.full_name} 
                        <span className="text-slate-500">({(viewItem.karigars || viewItem.created_from_job_bag?.karigars)?.karigar_code})</span>
                      </p>
                    </div>
                  </div>
                )}

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm">
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Vault Status & Timeline
                  </h3>
                  <div className="flex gap-8">
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase font-semibold mb-0.5">Manufactured / Added On</p>
                      <p className="text-xs font-mono font-medium text-slate-900">{formatDateTime(viewItem.created_at)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase font-semibold mb-0.5">Last Moved / Received</p>
                      <div className="flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                        <p className="text-xs font-mono font-bold text-emerald-700">{formatDateTime(viewItem.last_status_change_at || viewItem.updated_at)}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-6">
                  
                  <div className="relative w-full md:w-48 h-48 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center shrink-0 overflow-hidden shadow-sm group">
                    {isUploadingImage ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 z-10">
                        <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mb-2" />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">Uploading...</span>
                      </div>
                    ) : viewItem.image_url ? (
                      <img src={viewItem.image_url} alt="Item" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center text-slate-400">
                        <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">No Image</span>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-2 transition-opacity z-20">
                      {viewItem.image_url && (
                        <Button 
                          size="sm" 
                          variant="secondary" 
                          className="h-8 text-xs font-bold w-32 shadow-lg" 
                          onClick={() => setFullScreenImage(viewItem.image_url!)}
                        >
                          <ZoomIn className="w-3.5 h-3.5 mr-1.5" /> View Full
                        </Button>
                      )}
                      
                      {canEdit && (
                        <label className="cursor-pointer bg-white text-slate-900 h-8 flex items-center justify-center rounded-md text-xs font-bold shadow-lg hover:bg-slate-100 w-32">
                          <Upload className="w-3.5 h-3.5 mr-1.5" /> {viewItem.image_url ? 'Change Photo' : 'Upload Photo'}
                          <input type="file" className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, viewItem.id, viewItem._type)} />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 grid grid-cols-2 gap-4">
                    <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm space-y-1">
                      <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Database className="w-3 h-3 text-amber-500"/> Metal Info</Label>
                      <p className="text-sm font-bold text-slate-900">{viewItem.metal_type} {viewItem.purity_karat !== 'N/A' ? `(${viewItem.purity_karat})` : ''}</p>
                      <p className="text-xs text-slate-500">{viewItem.purity_percent}% Purity • {viewItem.metal_color || 'Std Color'}</p>
                    </div>
                    
                    <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm space-y-3">
                      <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Gem className="w-3 h-3 text-blue-500"/> Stone Details
                      </Label>
                      <div>
                         <p className="text-lg font-black text-slate-900 leading-none">{getStoneTotals(viewItem).aggWt.toFixed(2)} <span className="text-xs text-slate-500 font-medium">cts</span></p>
                         <p className="text-xs font-semibold text-slate-500 mt-1">{getStoneTotals(viewItem).aggPcs} Total Pieces</p>
                      </div>
                      
                      {(getStoneTotals(viewItem).solWt > 0 || getStoneTotals(viewItem).meleeWt > 0) && (
                        <div className="pt-3 border-t border-slate-100 flex justify-between">
                           {getStoneTotals(viewItem).solWt > 0 && (
                             <div>
                               <p className="text-[9px] uppercase tracking-widest font-bold text-slate-400">Solitaire</p>
                               <p className="text-xs font-bold text-slate-700">{getStoneTotals(viewItem).solWt.toFixed(2)}ct <span className="text-[10px] font-normal">({getStoneTotals(viewItem).solPcs}p)</span></p>
                             </div>
                           )}
                           {getStoneTotals(viewItem).meleeWt > 0 && (
                             <div className="text-right">
                               <p className="text-[9px] uppercase tracking-widest font-bold text-slate-400">Melee / Side</p>
                               <p className="text-xs font-bold text-slate-700">{getStoneTotals(viewItem).meleeWt.toFixed(2)}ct <span className="text-[10px] font-normal">({getStoneTotals(viewItem).meleePcs}p)</span></p>
                             </div>
                           )}
                        </div>
                      )}
                    </div>
                    
                    <div className="bg-white p-4 border border-slate-200 rounded-xl shadow-sm space-y-1 col-span-2">
                      <Label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Box className="w-3 h-3 text-emerald-500"/> 
                        {viewItem._type === 'repair' ? 'Added Materials (Consumed)' : 'Physical Weights'}
                      </Label>
                      <div className="flex justify-between items-end mt-1">
                        <div>
                           <p className="text-[10px] text-slate-400 font-medium">{viewItem._type === 'repair' ? 'Customer Gross' : 'Gross'}</p>
                           <p className="text-sm font-semibold">{viewItem.gross_weight_g}g</p>
                        </div>
                        <div>
                           <p className="text-[10px] text-slate-400 font-medium text-center">{viewItem._type === 'repair' ? 'Gold Added' : 'Net'}</p>
                           <p className="text-sm font-bold text-emerald-700">{viewItem.net_weight_g}g</p>
                        </div>
                        <div className="text-right">
                           <p className="text-[10px] text-slate-400 font-medium">Wastage</p>
                           <p className="text-sm font-semibold text-red-600">{viewItem.wastage_weight_g || 0}g</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="bg-slate-50 border-b border-slate-200 px-4 py-2">
                    <h3 className="text-xs font-bold text-slate-600 uppercase tracking-widest">Compliance & Specs</h3>
                  </div>
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">HUID Code</p>
                      <p className="text-xs font-mono font-bold text-slate-900 mt-0.5">{viewItem.huid_code || '---'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">HSN Code</p>
                      <p className="text-xs font-mono font-bold text-slate-900 mt-0.5">{viewItem.hsn_code || '---'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Item Size</p>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5">{viewItem.item_size || 'Standard'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Diamond Quality</p>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5">
                        {viewItem.diamond_shape ? `${viewItem.diamond_shape} ` : ''}
                        {viewItem.diamond_color ? `${viewItem.diamond_color}/` : ''}
                        {viewItem.diamond_clarity || '---'}
                      </p>
                    </div>
                  </div>
                  {viewItem.remarks && (
                    <div className="p-4 pt-0 border-t border-slate-100 mt-2">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-2 mt-3">General Remarks</p>
                      <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-md border border-slate-200">
                        {viewItem.remarks}
                      </div>
                    </div>
                  )}
                </div>

                {/* AUDIT HISTORY TIMELINE */}
                {viewItem.audit_history && viewItem.audit_history.length > 0 && (
                  <div className="bg-white border border-rose-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 flex items-center gap-2">
                      <History className="w-3.5 h-3.5 text-rose-600" />
                      <h3 className="text-xs font-bold text-rose-800 uppercase tracking-widest">Weight Audit History</h3>
                    </div>
                    <div className="p-4 space-y-3">
                      {viewItem.audit_history.map((log, idx) => (
                        <div key={idx} className="bg-rose-50/30 border border-rose-100 p-3 rounded-lg text-xs">
                          <div className="flex justify-between items-center mb-2 border-b border-rose-100 pb-2">
                            <span className="font-bold text-slate-800">{log.user_name}</span>
                            <span className="text-[10px] font-mono text-slate-500">{log.timestamp}</span>
                          </div>
                          <p className="font-medium text-slate-700 mb-1">Reason: <span className="font-normal">{log.reason}</span></p>
                          <p className="font-mono text-[10px] text-slate-500 bg-white p-2 rounded border border-slate-100">{log.changes}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="bg-slate-50 border-b border-slate-200 px-4 py-2">
                    <h3 className="text-xs font-bold text-slate-600 uppercase tracking-widest">Costing Ledger</h3>
                  </div>
                  <div className="p-4 space-y-3">
                    {viewItem._type !== 'repair' && (
                      <>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Cost Price (System)</span>
                          <span className="font-mono font-semibold">₹{(viewItem.cost_price || 0).toLocaleString()}</span>
                        </div>
                        <div className="border-t border-slate-100 pt-3 mt-1 flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Metal Base Cost</span>
                          <span className="font-mono font-semibold">₹{(viewItem.cost_metal || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Stone Cost</span>
                          <span className="font-mono font-semibold">₹{(viewItem.cost_stone || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500 font-medium">Making / Labor</span>
                          <span className="font-mono font-semibold">₹{(viewItem.cost_making || 0).toLocaleString()}</span>
                        </div>
                        <div className="border-t border-slate-100 pt-3 flex justify-between items-center">
                          <span className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">Total Sourcing Cost</span>
                          <span className="font-mono font-bold text-sm">₹{(viewItem.cost_total || 0).toLocaleString()}</span>
                        </div>
                      </>
                    )}
                    <div className="border-t border-slate-200 pt-3 flex justify-between items-center bg-indigo-50/50 -mx-4 px-4 pb-1">
                      <span className="text-[10px] font-black text-indigo-800 uppercase tracking-widest">{viewItem._type === 'repair' ? 'Service Billable' : 'Retail MRP'}</span>
                      <span className="font-mono font-black text-lg text-indigo-700">₹{(viewItem.mrp || 0).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!fullScreenImage} onOpenChange={(val) => !val && setFullScreenImage(null)}>
        <DialogContent className="sm:max-w-[800px] w-[95vw] h-[85vh] p-0 overflow-hidden bg-black/95 backdrop-blur-2xl border border-white/10 flex items-center justify-center shadow-2xl z-[60] group">
          <Button 
            variant="ghost" 
            size="icon" 
            className="absolute top-4 right-4 z-50 bg-black/50 hover:bg-white text-white hover:text-black rounded-full transition-colors" 
            onClick={() => setFullScreenImage(null)}
          >
            <X className="w-5 h-5" />
          </Button>
          {fullScreenImage && (
            <img 
              src={fullScreenImage} 
              alt="Full Size" 
              className="w-full h-full object-contain pointer-events-none select-none transition-transform duration-500 hover:scale-105" 
            />
          )}
        </DialogContent>
      </Dialog>

    </div>
  )
}

// --- HYBRID RENDER TABLE ---
function InventoryTable({ data, warehouses, isSoldTab, selectedIds, setSelectedIds, editingMrpId, setEditingId, editingMrpVal, setEditingMrpVal, handleSaveMrp, handleStatusChange, handleOpenFullEdit, handleSingleTransfer, setViewItem, canEdit, canChangeStatus, observerRef }: any) {
  const getWarehouseName = (wId: string) => warehouses.find((w: any) => w.id === wId)?.name || 'Unknown Vault'

  return (
    <div className="h-full flex flex-col">
      {/* DESKTOP VIEW */}
      <div className="hidden md:block overflow-x-auto custom-scrollbar">
        <Table>
          <TableHeader className="bg-slate-50/80 border-b border-slate-200">
            <TableRow className="hover:bg-transparent border-none">
              {!isSoldTab && (
                <TableHead className="w-[40px] px-4 h-10">
                  <Checkbox 
                    checked={selectedIds.length > 0 && selectedIds.length === data.length} 
                    onCheckedChange={() => setSelectedIds(selectedIds.length === data.length ? [] : data.map((i: any) => i.id))} 
                    className="rounded-[4px] border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600"
                  />
                </TableHead>
              )}
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10">Item Code / Design SKU</TableHead>
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10">Specs</TableHead>
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10 text-right px-4 w-[160px]">Weights</TableHead>
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10">Vault Timeline</TableHead>
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10 text-center">Status / Location</TableHead>
              <TableHead className="text-[10px] font-bold uppercase tracking-wider text-slate-500 h-10 w-[140px] text-right">Price/Value</TableHead>
              <TableHead className="w-[120px] text-right px-6"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length === 0 ? (
               <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-slate-400 font-medium">No items found in this category.</TableCell>
               </TableRow>
            ) : data.map((item: any) => {
              const { aggWt, stnWt, aggPcs } = getStoneTotals(item);
              const karigar = item.karigars || item.created_from_job_bag?.karigars;
              
              return (
                <TableRow key={item._rowKey || item.id} className={cn("transition-colors border-b border-slate-100 last:border-0 hover:bg-slate-50/80", selectedIds.includes(item.id) && "bg-indigo-50/30")}>
                  {!isSoldTab && (
                    <TableCell className="px-4 py-3">
                      <Checkbox 
                        checked={selectedIds.includes(item.id)} 
                        onCheckedChange={() => setSelectedIds((prev: any) => prev.includes(item.id) ? prev.filter((i: any) => i !== item.id) : [...prev, item.id])} 
                        disabled={item.status === 'sold' || item.status === 'sold_unbilled' || item.status === 'delivered'} 
                        className="rounded-[4px] border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600 disabled:opacity-30"
                      />
                    </TableCell>
                  )}
                  <TableCell className="py-3">
                    <div className="flex flex-col items-start">
                       <div className="flex items-center gap-1.5 mb-1">
                          <Package className="w-3 h-3 text-indigo-500" />
                          <span className="font-mono font-bold text-sm text-indigo-900 tracking-tight leading-tight">{item.barcode}</span>
                       </div>
                       <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">SKU:</span>
                          <span className="text-xs text-slate-700 font-semibold">{item.sku_reference || 'NO SKU'}</span>
                       </div>
                       
                       <div className="flex gap-1 mt-1.5 flex-wrap">
                       {item.is_order_item && <Badge className="bg-indigo-100 text-indigo-700 border-indigo-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">ORDER ITEM</Badge>}
                         {item.is_sp_item && <Badge className="bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">SP ITEM</Badge>}
                         {karigar && <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4" title={karigar.full_name}>Mkr: {karigar.karigar_code || karigar.full_name}</Badge>}
                         {item.is_exchanged && <Badge className="bg-rose-100 text-rose-700 border-rose-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">Exchange</Badge>}
                         {item.item_category?.toLowerCase().includes('old gold') && <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">Buyback</Badge>}
                         {item.is_custom_order && <Badge className="bg-purple-100 text-purple-700 border-purple-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">Custom: {item.custom_orders?.origin?.name || 'Branch'}</Badge>}
                         {item.is_repair_ticket && <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[9px] uppercase tracking-widest px-1 py-0 h-4">Repair: {item.origin_name}</Badge>}
                       </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                     <div className="text-xs font-semibold text-slate-900">{item.item_category}</div>
                     <div className="text-[10px] text-slate-500 font-medium uppercase tracking-wider mt-0.5">{item.metal_type} {item.purity_karat !== 'N/A' ? `(${item.purity_karat})` : ''}</div>
                     
                     {(item.diamond_shape || item.diamond_color || item.diamond_clarity) && (
                       <div className="text-[9px] text-blue-600 font-bold uppercase tracking-widest mt-1.5 flex items-center gap-1">
                         <Gem className="w-2.5 h-2.5 shrink-0" />
                         <span className="truncate max-w-[120px]" title={[item.diamond_shape, item.diamond_color, item.diamond_clarity].filter(Boolean).join(' • ')}>
                           {[item.diamond_shape, item.diamond_color, item.diamond_clarity].filter(Boolean).join(' • ')}
                         </span>
                       </div>
                     )}
                  </TableCell>

                  <TableCell className="text-right px-4 py-3">
                     <div className="flex flex-col items-end group relative pr-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {item.net_weight_g?.toFixed(3)}g 
                          <span className={cn("text-[9px] font-bold ml-1", item._type === 'repair' ? "text-amber-500" : "text-slate-400")}>
                            {item._type === 'repair' ? 'ADDED' : 'NET'}
                          </span>
                        </span>
                        <span className="text-[10px] text-blue-600 font-semibold uppercase mt-0.5">
                          {aggWt.toFixed(2)}ct 
                          <span className={cn("text-[9px] font-bold ml-1", item._type === 'repair' ? "text-amber-500" : "text-slate-400")}>
                            {item._type === 'repair' ? 'ADDED' : 'STN'}
                          </span>
                        </span>
                     </div>
                  </TableCell>
                  
                  <TableCell className="py-3">
                     <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5" title="Last Updated / Received in Vault">
                           <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                           <span className="text-[10px] font-mono font-bold text-emerald-700">{formatDateShort(item.last_status_change_at || item.updated_at)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 opacity-60" title="Manufactured Date">
                           <CalendarDays className="w-3 h-3 text-slate-400" />
                           <span className="text-[9px] font-mono text-slate-500">{formatDateShort(item.created_at)}</span>
                        </div>
                     </div>
                  </TableCell>

                  <TableCell className="text-center py-3">
                     <span className={cn("inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border", 
                        item._type === 'repair' ? "bg-amber-50 text-amber-700 border-amber-200" :
                        (item.status === 'in_stock' || item.status === 'in_vault') ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-500 border-slate-200")}>
                        {item.status.replace(/_/g, ' ')}
                     </span>
                     <div className="mt-1 flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
                       <Store className="w-2.5 h-2.5" />
                       {getWarehouseName(item.warehouse_id)}
                     </div>
                  </TableCell>
                  
                  <TableCell className="text-right py-3 pr-4">
                     {editingMrpId === item.id && canEdit ? (
                       <div className="flex items-center justify-end gap-1.5">
                         <Input className="h-8 w-20 text-xs font-semibold rounded-md border-slate-300 focus-visible:ring-indigo-500" value={editingMrpVal} onChange={e => setEditingMrpVal(e.target.value)} autoFocus />
                         <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-md shadow-sm border border-emerald-100 shrink-0" onClick={() => handleSaveMrp(item.id)}>
                           <Check className="w-4 h-4" />
                         </Button>
                       </div>
                     ) : (
                       <div className={`group flex items-center justify-end gap-2 ${canEdit ? 'cursor-pointer' : ''}`} onClick={() => { if(canEdit && !isSoldTab && !item.is_repair_ticket) { setEditingId(item.id); setEditingMrpVal(item.mrp?.toString() || '') }}}>
                         <span className="text-xs font-bold text-slate-900">
                            {item.mrp ? `₹${item.mrp.toLocaleString()}` : 'TBD'}
                         </span>
                         {canEdit && !isSoldTab && !item.is_repair_ticket && <Edit2 className="w-3 h-3 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-indigo-600 transition-all" />}
                       </div>
                     )}
                  </TableCell>
                  
                  <TableCell className="text-right px-6 py-3">
                     <div className="flex justify-end gap-1.5">
                     {canChangeStatus && !item.is_repair_ticket && (
                        <Select value={item.status} onValueChange={(val) => handleStatusChange(item, val)}>
                          <SelectTrigger className="h-8 w-[130px] text-[10px] font-bold border-slate-200 bg-white rounded-md focus:ring-indigo-500 shadow-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl border-slate-200 shadow-xl z-50">
                            <SelectItem value="in_stock"          className="text-xs font-medium">In Stock</SelectItem>
                            <SelectItem value="in_vault"          className="text-xs font-medium">In Vault</SelectItem>
                            <SelectItem value="transit"           className="text-xs font-medium">In Transit</SelectItem>
                            {!item.is_sp_item && <SelectItem value="sold" className="text-xs font-medium text-rose-600">Sold</SelectItem>}
                            <SelectItem value="job_work_out"      className="text-xs font-medium">Job Work Out</SelectItem>
                            <SelectItem value="pending_repair"    className="text-xs font-medium">Pending Repair</SelectItem>
                            <SelectItem value="pending_melting"   className="text-xs font-medium">Pending Melting</SelectItem>
                            <SelectItem value="melting"           className="text-xs font-medium">Melting</SelectItem>
                            <SelectItem value="disputed"          className="text-xs font-medium">Disputed</SelectItem>
                            <SelectItem value="written_off_lost"  className="text-xs font-medium text-rose-600">Written Off / Lost</SelectItem>
                            {isSoldTab && !item.is_sp_item && <SelectItem value="sold_unbilled" className="text-xs font-medium text-rose-600">Sold Unbilled</SelectItem>}
                            {isSoldTab && !item.is_sp_item && <SelectItem value="delivered" className="text-xs font-medium text-rose-600">Delivered</SelectItem>}
                          </SelectContent>
                        </Select>
                      )}
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors" onClick={() => setViewItem(item)} title="View Full Details">
                          <Eye className="h-4 w-4" />
                        </Button>
                        
                        {canEdit && !isSoldTab && !item.is_repair_ticket && (
                           <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors" onClick={() => handleOpenFullEdit(item)} title="Edit Master Details">
                             <Edit2 className="h-4 w-4" />
                           </Button>
                        )}
                        
                        {!isSoldTab && (item.status === 'in_stock' || item.status === 'in_vault' || item.status === 'fixed_ready_for_dispatch') && (
                           <Button variant="ghost" size="icon" className="h-8 w-8 text-indigo-600 border-indigo-200 bg-indigo-50" onClick={() => handleSingleTransfer(item)} title="Transfer">
                          <Truck className="h-3.5 w-3.5" />
                        </Button>
                        )}
                     </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* MOBILE VIEW */}
      <div className="md:hidden flex flex-col gap-3 bg-slate-50/50 p-3 flex-1 overflow-y-auto custom-scrollbar">
        {data.length === 0 ? (
           <div className="text-center py-12 text-slate-400 font-medium">No items found in this category.</div>
        ) : data.map((item: any) => {
           const { aggWt, stnWt } = getStoneTotals(item);
           const karigar = item.karigars || item.created_from_job_bag?.karigars;
           
           return (
            <div key={item._rowKey || item.id} className={cn("bg-white border rounded-xl p-4 shadow-sm flex flex-col gap-3", selectedIds.includes(item.id) ? "border-indigo-300 ring-1 ring-indigo-100" : "border-slate-200")}>
              <div className="flex justify-between items-start">
                 <div className="flex items-start gap-3">
                   {!isSoldTab && (
                     <Checkbox 
                       checked={selectedIds.includes(item.id)} 
                       onCheckedChange={() => setSelectedIds((prev: any) => prev.includes(item.id) ? prev.filter((i: any) => i !== item.id) : [...prev, item.id])} 
                       disabled={item.status === 'sold' || item.status === 'sold_unbilled' || item.status === 'delivered'}
                       className="mt-1 rounded-[4px] border-slate-300 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600 disabled:opacity-30"
                     />
                   )}
                   <div>
                     <div className="flex items-center gap-1.5 mb-0.5">
                        <Package className="w-3 h-3 text-indigo-500" />
                        <span className="font-mono font-bold text-sm text-indigo-900 tracking-tight leading-tight">{item.barcode}</span>
                     </div>
                     <div className="flex items-center gap-1 mb-1">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">SKU:</span>
                        <span className="text-[11px] text-slate-700 font-semibold">{item.sku_reference || 'NO SKU'}</span>
                     </div>
                     
                     <div className="flex items-center gap-2 mt-1">
                       <div className="flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                         <Clock className="w-3 h-3" /> {formatDateShort(item.last_status_change_at || item.updated_at)}
                       </div>
                       <span className="text-slate-300">|</span>
                       <div className="flex items-center gap-1 text-[10px] text-slate-500 font-semibold">
                         <Store className="w-3 h-3" /> {getWarehouseName(item.warehouse_id)}
                       </div>
                     </div>

                     <div className="flex flex-wrap gap-1 mt-1.5">
                     {item.is_order_item && <span className="block text-[9px] font-bold text-indigo-600 uppercase tracking-widest border border-indigo-200 px-1 py-0.5 rounded bg-indigo-50">ORDER ITEM</span>}
                        {item.is_sp_item && <span className="block text-[9px] font-bold text-fuchsia-600 uppercase tracking-widest border border-fuchsia-200 px-1 py-0.5 rounded bg-fuchsia-50">SP ITEM</span>}
                        {karigar && <span className="block text-[9px] font-bold text-indigo-600 uppercase tracking-widest">Maker: {karigar.full_name}</span>}
                        {item.is_custom_order && <span className="block text-[9px] font-bold text-purple-600 uppercase tracking-widest">Custom: {item.custom_orders?.origin?.name || 'Branch'}</span>}
                        {item.is_repair_ticket && <span className="block text-[9px] font-bold text-amber-600 uppercase tracking-widest">Repair: {item.origin_name}</span>}
                     </div>
                   </div>
                 </div>
                 
                 <div className="flex gap-2 items-center">
                   {canEdit && !isSoldTab && !item.is_repair_ticket && (
                     <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-amber-600 bg-slate-50" onClick={() => handleOpenFullEdit(item)}>
                        <Edit2 className="h-3.5 w-3.5" />
                     </Button>
                   )}
                   <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-indigo-600 bg-slate-50" onClick={() => setViewItem(item)}>
                      <Eye className="h-3.5 w-3.5" />
                   </Button>
                 </div>
              </div>
              
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-100 mt-1">
              <div>
                   <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Specs</p>
                   <p className="text-xs font-semibold text-slate-900">{item.item_category}</p>
                   <p className="text-[10px] text-slate-500">{item.metal_type} {item.purity_karat !== 'N/A' ? `(${item.purity_karat})` : ''}</p>
                   
                   {(item.diamond_shape || item.diamond_color || item.diamond_clarity) && (
                     <div className="text-[9px] text-blue-600 font-bold uppercase tracking-widest mt-1.5 flex items-center gap-1">
                       <Gem className="w-2.5 h-2.5 shrink-0" />
                       <span className="truncate max-w-[120px]" title={[item.diamond_shape, item.diamond_color, item.diamond_clarity].filter(Boolean).join(' • ')}>
                         {[item.diamond_shape, item.diamond_color, item.diamond_clarity].filter(Boolean).join(' • ')}
                       </span>
                     </div>
                   )}
                 </div>

                 <div className="text-right">
                   <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5 flex justify-end items-center gap-1">
                     {item._type === 'repair' ? 'Materials Added' : 'Weights'}
                   </p>
                   <p className="text-xs font-semibold text-slate-900">
                     {item.net_weight_g?.toFixed(3)}g 
                     <span className={cn("text-[9px] font-bold ml-1", item._type === 'repair' ? "text-amber-500" : "text-slate-400")}>
                       {item._type === 'repair' ? 'ADDED' : 'NET'}
                     </span>
                   </p>
                   <p className="text-[10px] text-blue-600 font-semibold">
                     {aggWt.toFixed(2)}ct 
                     <span className={cn("text-[9px] font-bold ml-1", item._type === 'repair' ? "text-amber-500" : "text-slate-400")}>
                       {item._type === 'repair' ? 'ADDED' : 'STN'}
                     </span>
                   </p>
                 </div>
              </div>

              <div className="flex justify-between items-end pt-1">
                 <div>
                   <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Retail Price</p>
                   {editingMrpId === item.id && canEdit ? (
                     <div className="flex items-center gap-1.5">
                       <Input className="h-8 w-24 text-xs font-semibold rounded-md border-slate-300 focus-visible:ring-indigo-500" value={editingMrpVal} onChange={e => setEditingMrpVal(e.target.value)} autoFocus />
                       <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-md shadow-sm border border-emerald-100" onClick={() => handleSaveMrp(item.id)}>
                         <Check className="w-4 h-4" />
                       </Button>
                     </div>
                   ) : (
                     <div className={`group flex items-center gap-2 w-max ${canEdit ? 'cursor-pointer' : ''}`} onClick={() => { if(canEdit && !isSoldTab && !item.is_repair_ticket) { setEditingId(item.id); setEditingMrpVal(item.mrp?.toString() || '') }}}>
                       <span className="text-sm font-bold text-slate-900">{item.mrp ? `₹${item.mrp.toLocaleString()}` : 'TBD'}</span>
                       {canEdit && !isSoldTab && !item.is_repair_ticket && <Edit2 className="w-3.5 h-3.5 text-slate-400" />}
                     </div>
                   )}
                 </div>
                 <div className="flex gap-1.5">
                 {canChangeStatus && !item.is_repair_ticket && (
                    <Select value={item.status} onValueChange={(val) => handleStatusChange(item, val)}>
                      <SelectTrigger className="h-8 w-[120px] text-[10px] font-bold border-slate-200 bg-white rounded-md focus:ring-indigo-500">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl border-slate-200 shadow-xl z-50">
                        <SelectItem value="in_stock"          className="text-xs font-medium">In Stock</SelectItem>
                        <SelectItem value="in_vault"          className="text-xs font-medium">In Vault</SelectItem>
                        <SelectItem value="transit"           className="text-xs font-medium">In Transit</SelectItem>
                        {!item.is_sp_item && <SelectItem value="sold" className="text-xs font-medium text-rose-600">Sold</SelectItem>}
                        <SelectItem value="job_work_out"      className="text-xs font-medium">Job Work Out</SelectItem>
                        <SelectItem value="pending_repair"    className="text-xs font-medium">Pending Repair</SelectItem>
                        <SelectItem value="pending_melting"   className="text-xs font-medium">Pending Melting</SelectItem>
                        <SelectItem value="melting"           className="text-xs font-medium">Melting</SelectItem>
                        <SelectItem value="disputed"          className="text-xs font-medium">Disputed</SelectItem>
                        <SelectItem value="written_off_lost"  className="text-xs font-medium text-rose-600">Written Off / Lost</SelectItem>
                        {isSoldTab && !item.is_sp_item && <SelectItem value="sold_unbilled" className="text-xs font-medium text-rose-600">Sold Unbilled</SelectItem>}
                        {isSoldTab && !item.is_sp_item && <SelectItem value="delivered" className="text-xs font-medium text-rose-600">Delivered</SelectItem>}
                      </SelectContent>
                    </Select>
                  )}
                   
                   {!isSoldTab && (item.status === 'in_stock' || item.status === 'in_vault' || item.status === 'fixed_ready_for_dispatch') && (
                     <Button variant="outline" size="icon" className="h-8 w-8 text-indigo-600 border-indigo-200 bg-indigo-50" onClick={() => handleSingleTransfer(item)}>
                    <Truck className="h-3.5 w-3.5" />
                  </Button>
                   )}
                 </div>
              </div>
            </div>
           )
        })}
        <div ref={observerRef} className="h-12 w-full flex items-center justify-center mt-2"></div>
      </div>
    </div>
  )
}