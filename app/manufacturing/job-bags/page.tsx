"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { 
  Plus, Search, ChevronLeft, ChevronRight, ArrowLeft, LayoutDashboard, 
  RefreshCw, Database, Loader2, Briefcase, User, CheckCircle2,
  Package, Filter, Wand2, CalendarDays, Bell, Wrench,
  Check, Banknote, HardHat, Scale, History
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
  SheetDescription, SheetTrigger, SheetFooter
} from "@/components/ui/sheet";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";

// Standard Jewelry Dictionaries
// Standard Jewelry Dictionaries
const STANDARD_CATEGORIES = [
  'BANGLE', 'BRACELET', 'GENTS RING', 'GENTS STUD', 
  'LADIES RING', 'NECKLACE SET', 'NOSEPIN', 
  'PENDANT', 'TANMANIA', 'TOPS'
];
const STANDARD_DESIGNS = ['CUSTOM-01', 'Casting-Std', 'Handmade-Classic', 'Kundan-Work', 'Temple-Jewelry', 'Polki-Set', 'CNC-Design'];
export default function JobBagPage() {
  const { appUser } = useAuth();
  const router = useRouter();

  // Ledger / KPI / Routing bags (all non-closed bags, chunk-fetched safely past 1000)
  const [ledgerBags, setLedgerBags] = useState<any[]>([]);
  // Server-side paginated bags for Active & History tabs
  const [pagedBags, setPagedBags] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [tableLoading, setTableLoading] = useState(true);

  const [karigars, setKarigars] = useState<any[]>([]);
  
  // Pending Routing States
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState("");
  const [debouncedOrderSearch, setDebouncedOrderSearch] = useState("");
  const [orderBranchFilter, setOrderBranchFilter] = useState("all");
  const [orderCategoryFilter, setOrderCategoryFilter] = useState("all");
  const [orderSort, setOrderSort] = useState<"asc" | "desc">("asc"); // Oldest first by default
  const [orderPage, setOrderPage] = useState(1);
  const orderPageSize = 15;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedOrderSearch(orderSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [orderSearch]);

  useEffect(() => {
    setOrderPage(1);
  }, [debouncedOrderSearch, orderBranchFilter, orderCategoryFilter, orderSort]);
  const [pendingRepairs, setPendingRepairs] = useState<any[]>([]);
  const [pendingRestocks, setPendingRestocks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingLink, setPendingLink] = useState<{type: 'order' | 'repair' | 'restock', id: string} | null>(null);
  
  // Sheet/Modal states
  const [isCreating, setIsCreating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  
  const [isRepairsModalOpen, setIsRepairsModalOpen] = useState(false);
  const [selectedRepair, setSelectedRepair] = useState<any>(null);

  const [isRestocksModalOpen, setIsRestocksModalOpen] = useState(false);
  const [selectedRestock, setSelectedRestock] = useState<any>(null);

  const [routingBagId, setRoutingBagId] = useState<string>('new');
  const [isRouting, setIsRouting] = useState(false);

  // Tabs, Filters, Sorting & Pagination State
  const [activeTab, setActiveTab] = useState<"bags" | "ledgers" | "history">("bags");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [karigarFilter, setKarigarFilter] = useState("all");
  const [dateSort, setDateSort] = useState("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [showCustomCategory, setShowCustomCategory] = useState(false);
  const [showCustomDesign, setShowCustomDesign] = useState(false);

  const [form, setForm] = useState({
    job_bag_number: "", product_category: "", design_code: "",
    gold_expected_weight_g: "", diamond_expected_weight_cts: "", karigar_id: "",
    issue_date: new Date().toISOString().split('T')[0], expected_return_date: ""
  });

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [customCategoryInput, setCustomCategoryInput] = useState("");

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const addCustomCategory = () => {
    const val = customCategoryInput.trim().toUpperCase();
    if (!val) return;
    if (!selectedCategories.includes(val)) {
      setSelectedCategories((prev) => [...prev, val]);
    }
    setCustomCategoryInput("");
  };

  // Debounce search input (300ms) so typing doesn't spam Supabase
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to page 1 whenever filters, search, tab, or pageSize change
  useEffect(() => {
    setPage(1);
  }, [activeTab, debouncedSearch, statusFilter, karigarFilter, dateSort, pageSize]);

  // 1. Fetch Metadata, Routing Queues & Active Ledger (chunked to avoid 1000-row cap)
  const fetchMetaAndLedger = useCallback(async () => {
    if (!appUser) return;
    setLoading(true);
    try {
      const fetchAllNonClosedBags = async () => {
        let all: any[] = [];
        let from = 0;
        const step = 1000;
        while (true) {
          const { data, error } = await supabase
            .from("job_bags")
            .select("*, karigars(full_name), inventory_items(net_weight_g), job_bag_items(id, status, custom_order_id, store_restock_id)")
            .eq("company_id", appUser.company_id)
            .neq("status", "closed")
            .order("created_at", { ascending: false })
            .range(from, from + step - 1);

          if (error) throw error;
          if (!data || data.length === 0) break;
          all = all.concat(data);
          if (data.length < step) break;
          from += step;
        }
        return all;
      };

      const [nonClosedBags, kRes, ordCountRes, repRes, restockRes, whRes] = await Promise.all([
        fetchAllNonClosedBags(),
        supabase.from("karigars").select("*").eq("company_id", appUser.company_id).eq("is_active", true),
        supabase.from("custom_orders").select("id", { count: "exact", head: true }).eq("company_id", appUser.company_id).eq("status", "pending_manufacturing"),
        supabase.from("repair_tickets").select("*, origin:warehouses!repair_tickets_origin_warehouse_id_fkey(name)").eq("company_id", appUser.company_id).eq("status", "received_at_ho"),
        supabase.from("branch_restock_requests").select("*, warehouses(name)").eq("company_id", appUser.company_id).eq("status", "pending_ho"),
        supabase.from("warehouses").select("id, name").eq("company_id", appUser.company_id).order("name")
      ]);

      setLedgerBags(nonClosedBags);
      if (kRes.error) throw kRes.error;
      setKarigars(kRes.data || []);

      setPendingOrdersCount(ordCountRes.count || 0);
      setPendingRepairs(repRes.data || []);
      setPendingRestocks(restockRes.data || []);
      setWarehouses(whRes.data || []);
    } catch (err: any) {
      toast.error(`Error loading workshop data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [appUser]);

  // 2. Server-Side Paginated Query for Active & History Tables
  const fetchPagedBags = useCallback(async () => {
    if (!appUser || activeTab === "ledgers") return;
    setTableLoading(true);
    try {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from("job_bags")
        .select(
          "*, karigars(full_name), inventory_items(net_weight_g), job_bag_items(id, status, custom_order_id, store_restock_id)",
          { count: "exact" }
        )
        .eq("company_id", appUser.company_id);

      // Tab-level status scope
      if (activeTab === "bags") {
        if (statusFilter === "awaiting_issue") query = query.eq("status", "open");
        else if (statusFilter === "in_progress" || statusFilter === "partially_received") query = query.eq("status", "in_progress");
        else query = query.in("status", ["open", "in_progress"]);
      } else if (activeTab === "history") {
        if (statusFilter === "completed") query = query.eq("status", "completed");
        else if (statusFilter === "closed") query = query.eq("status", "closed");
        else query = query.in("status", ["completed", "closed"]);
      }

      if (karigarFilter !== "all") {
        query = query.eq("karigar_id", karigarFilter);
      }

      if (debouncedSearch) {
        const q = debouncedSearch.replace(/[%_,]/g, "");
        query = query.or(`job_bag_number.ilike.%${q}%,design_code.ilike.%${q}%,product_category.ilike.%${q}%`);
      }

      const { data, count, error } = await query
        .order("created_at", { ascending: dateSort === "asc" })
        .range(from, to);

      if (error) throw error;
      setPagedBags(data || []);
      setTotalCount(count || 0);
    } catch (err: any) {
      toast.error(`Error loading job bags: ${err.message}`);
    } finally {
      setTableLoading(false);
    }
  }, [appUser, activeTab, page, pageSize, statusFilter, karigarFilter, debouncedSearch, dateSort]);

  const fetchPendingOrders = useCallback(async () => {
    if (!appUser || !isOrdersModalOpen) return;
    setOrdersLoading(true);
    try {
      const from = (orderPage - 1) * orderPageSize;
      const to = from + orderPageSize - 1;

      let query = supabase
        .from("custom_orders")
        .select("*, origin:origin_warehouse_id(name)", { count: "exact" })
        .eq("company_id", appUser.company_id)
        .eq("status", "pending_manufacturing");

      if (orderBranchFilter !== "all") {
        query = query.eq("origin_warehouse_id", orderBranchFilter);
      }
      if (orderCategoryFilter !== "all") {
        query = query.eq("item_category", orderCategoryFilter);
      }
      if (debouncedOrderSearch) {
        const q = debouncedOrderSearch.replace(/[%_,]/g, "");
        query = query.or(`order_number.ilike.%${q}%,design_reference.ilike.%${q}%,item_category.ilike.%${q}%`);
      }

      const { data, count, error } = await query
        .order("created_at", { ascending: orderSort === "asc" })
        .range(from, to);

      if (error) throw error;
      setPendingOrders(data || []);
      setPendingOrdersCount(count || 0);
    } catch (err: any) {
      toast.error(`Error loading store requests: ${err.message}`);
    } finally {
      setOrdersLoading(false);
    }
  }, [appUser, isOrdersModalOpen, orderPage, orderBranchFilter, orderCategoryFilter, debouncedOrderSearch, orderSort]);

  useEffect(() => {
    fetchPendingOrders();
  }, [fetchPendingOrders]);

  const orderTotalPages = Math.max(1, Math.ceil(pendingOrdersCount / orderPageSize));

  const fetchData = useCallback(() => {
    fetchMetaAndLedger();
    fetchPagedBags();
  }, [fetchMetaAndLedger, fetchPagedBags]);

  useEffect(() => {
    fetchMetaAndLedger();
  }, [fetchMetaAndLedger]);

  useEffect(() => {
    fetchPagedBags();
  }, [fetchPagedBags]);

  // Shared enrichment helper
  const enrichBag = useCallback((bag: any) => {
    const karigar = karigars.find(k => k.id === bag.karigar_id);
    const rate = Number(karigar?.default_labor_rate) || 350;
    const laborType = karigar?.labor_type || 'per_gram';
    
    const actualNetWeight = bag.inventory_items?.reduce((sum: number, item: any) => sum + (Number(item.net_weight_g) || 0), 0) || 0;
    const isFinalWeight = actualNetWeight > 0;
    const weightUsed = isFinalWeight ? actualNetWeight : (Number(bag.gold_expected_weight_g) || 0);

    const payout = (laborType === 'per_piece' || laborType === 'fixed') ? rate : weightUsed * rate;

    const totalItems = bag.job_bag_items?.length || 0;
    const receivedItems = bag.job_bag_items?.filter((i: any) => i.status === 'received').length || 0;
    const pendingItems = totalItems - receivedItems;

    let computedStatus = bag.status;
    if (bag.status === 'in_progress' && receivedItems > 0 && pendingItems > 0) computedStatus = 'partially_received';
    if (bag.status === 'open' && totalItems > 0) computedStatus = 'awaiting_issue';

    return {
      ...bag,
      payout,
      isFinalWeight, 
      rate_display: `₹${rate}/${laborType === 'per_piece' || laborType === 'fixed' ? 'pc' : 'g'}`,
      weight_used: weightUsed,
      labor_type: laborType,
      totalItems,
      receivedItems,
      pendingItems,
      computedStatus
    };
  }, [karigars]);

  // Enriched Ledger Bags (for KPIs & Karigar Ledger)
  const enrichedLedgerBags = useMemo(() => ledgerBags.map(enrichBag), [ledgerBags, enrichBag]);

  // Enriched Paged Bags (for Active & History Tables)
  const enrichedPagedBags = useMemo(() => {
    let rows = pagedBags.map(enrichBag);

    // Sub-filter computed status if selected
    if (statusFilter === "partially_received") {
      rows = rows.filter(j => j.computedStatus === "partially_received");
    }

    // Keep store requests pushed to bottom of current page
    return rows.sort((a, b) => {
      const aIsStoreReq = a.job_bag_items?.some((i: any) => i.custom_order_id || i.store_restock_id) || false;
      const bIsStoreReq = b.job_bag_items?.some((i: any) => i.custom_order_id || i.store_restock_id) || false;
      if (aIsStoreReq && !bIsStoreReq) return 1;
      if (!aIsStoreReq && bIsStoreReq) return -1;
      return 0;
    });
  }, [pagedBags, enrichBag, statusFilter]);

  const karigarLedgers = useMemo(() => {
    return karigars.map(karigar => {
      const rate = Number(karigar.default_labor_rate) || 350; 
      const laborType = karigar.labor_type || 'per_gram';
      
      const kBags = enrichedLedgerBags.filter(jb => jb.karigar_id === karigar.id && jb.status !== 'closed');
      const pendingBags = kBags.filter(jb => ['open', 'in_progress'].includes(jb.status));
      const readyBags = kBags.filter(jb => jb.status === 'completed');

      const pendingWeight = pendingBags.reduce((sum, jb) => sum + jb.weight_used, 0);
      const readyWeight = readyBags.reduce((sum, jb) => sum + jb.weight_used, 0);
      const totalWeight = pendingWeight + readyWeight;
      const estimatedPay = kBags.reduce((sum, jb) => sum + jb.payout, 0);

      return {
        ...karigar,
        rate, laborType,
        activeJobs: kBags.length,
        pendingWeight, readyWeight, totalWeight, estimatedPay
      };
    }).filter(k => k.activeJobs > 0);
  }, [enrichedLedgerBags, karigars]);

  const totalPendingGrams = karigarLedgers.reduce((sum, k) => sum + k.pendingWeight, 0);
  const totalReadyGrams = karigarLedgers.reduce((sum, k) => sum + k.readyWeight, 0);
  const totalPendingPayout = karigarLedgers.reduce((sum, k) => sum + k.estimatedPay, 0);
  const activeBagsCount = useMemo(
    () => ledgerBags.filter(j => ['open', 'in_progress'].includes(j.status)).length,
    [ledgerBags]
  );

  // Keep alias `jobBags` pointing to `ledgerBags` so your 3 routing modals at the bottom work with zero changes
  const jobBags = ledgerBags;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const generateJobRef = () => {
    const randomCode = Math.floor(10000 + Math.random() * 90000);
    setForm(prev => ({ ...prev, job_bag_number: `JB-${randomCode}` }));
  };

  const handleOpenSheet = (open: boolean) => {
    setIsOpen(open);
    if (open && !form.job_bag_number) generateJobRef();
    if (!open) {
      setPendingLink(null);
      setSelectedCategories([]);
      setCustomCategoryInput("");
    }
  };
  async function handleCreate() {
    if (!appUser) return;
    const categoryString = selectedCategories.join(", ");
    if (!form.job_bag_number || !form.karigar_id || !categoryString) {
      return toast.error("Please fill in the Job Ref, at least one Category, and Karigar.");
    }

    setIsCreating(true);
    try {
      const { data, error } = await supabase.rpc("create_job_bag", {
        p_company_id: appUser.company_id,
        p_job_bag_number: form.job_bag_number,
        p_product_category: categoryString,
        p_design_code: form.design_code || 'N/A',
        p_gold_expected_weight_g: Number(form.gold_expected_weight_g) || 0,
        p_diamond_expected_weight_cts: Number(form.diamond_expected_weight_cts) || 0,
        p_karigar_id: form.karigar_id,
        p_issue_date: form.issue_date,
        p_expected_return_date: form.expected_return_date || null,
        p_created_by: appUser.user_id
      });
      // ... rest unchanged      if (error) throw error;
      toast.success("Job Bag Created Successfully");
      
      let url = `/manufacturing/job-bags/${data}`;
      if (pendingLink) {
        if (pendingLink.type === 'order') url += `?custom_order=${pendingLink.id}`;
        if (pendingLink.type === 'repair') url += `?repair_ticket=${pendingLink.id}`;
        if (pendingLink.type === 'restock') url += `?store_restock=${pendingLink.id}`;
        setPendingLink(null);
      }
      
      router.push(url);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsCreating(false);
    }
  }

  const handleRouteItem = async (type: 'order' | 'repair' | 'restock') => {
    const item = type === 'order' ? selectedOrder : type === 'repair' ? selectedRepair : selectedRestock;
    if (!item) return;

    setIsRouting(true);
    try {
      let targetBagId = routingBagId;
      
      if (targetBagId === 'new') {
        let category = '';
        let designCode = '';
        let goldExpected = '';

        if (type === 'order') {
          category = item.item_category || '';
          designCode = item.design_reference || '';
          goldExpected = item.expected_gold_g?.toString() || '';
          setIsOrdersModalOpen(false);
        } else if (type === 'repair') {
          category = 'Repair Job';
          designCode = item.ticket_number || '';
          setIsRepairsModalOpen(false);
        } else if (type === 'restock') {
          category = 'Branch Restock';
          designCode = item.sku_reference || '';
          setIsRestocksModalOpen(false);
        }

        if (category) {
          const parsed = category
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          setSelectedCategories(parsed);
        } else {
          setSelectedCategories([]);
        }
        if (designCode && !STANDARD_DESIGNS.includes(designCode)) setShowCustomDesign(true);

        setForm(prev => ({
          ...prev,
          product_category: category,
          design_code: designCode,
          gold_expected_weight_g: goldExpected
        }));

        setPendingLink({ type, id: item.id });
        handleOpenSheet(true);
        return; 
      }

      if (type === 'order') {
        setIsOrdersModalOpen(false);
        router.push(`/manufacturing/job-bags/${targetBagId}?custom_order=${item.id}`);
      } else if (type === 'repair') {
        setIsRepairsModalOpen(false);
        router.push(`/manufacturing/job-bags/${targetBagId}?repair_ticket=${item.id}`);
      } else if (type === 'restock') {
        setIsRestocksModalOpen(false);
        router.push(`/manufacturing/job-bags/${targetBagId}?store_restock=${item.id}`);
      }
      
    } catch (err: any) {
      toast.error("Routing Error: " + err.message);
    } finally {
      setIsRouting(false);
    }
  };
  const getStatusBadge = (status: string, computedStatus: string) => {
    if (computedStatus === 'partially_received') return <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200/50 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">Partial Recv.</Badge>;
    if (computedStatus === 'awaiting_issue' || status === 'open') return <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-200/50 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">Awaiting Issue</Badge>;
    
    switch (status) {
      case "in_progress": return <Badge variant="outline" className="bg-purple-50 text-purple-600 border-purple-200/50 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">In Fabrication</Badge>;
      case "completed": return <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200/50 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">Completed</Badge>;
      case "closed": return <Badge variant="outline" className="bg-gray-100 text-gray-500 border-gray-200 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">Archived</Badge>;
      default: return <Badge variant="secondary" className="bg-gray-50 text-gray-600 border-gray-200/60 text-[10px] font-bold px-2 py-0.5 uppercase tracking-widest rounded-lg">{status}</Badge>;
    }
  };

  const ListSkeleton = () => (
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-2xl bg-white border border-gray-100" />
      ))}
    </div>
  );

  const renderJobBagTable = (bags: any[], isHistory = false) => {
    if (tableLoading) return <ListSkeleton/>;
    if (bags.length === 0) return (
      <div className="text-center py-20 bg-white border border-gray-200/60 rounded-2xl shadow-sm">
         <Package className="w-12 h-12 mx-auto mb-4 text-gray-300" strokeWidth={1.5} />
         <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
           {isHistory ? "No historical records found" : "No active jobs in registry"}
         </p>
      </div>
    );

    return (
      <>
        {/* DESKTOP VIEW */}
        <div className="hidden md:block overflow-hidden border border-gray-200/60 rounded-2xl bg-white shadow-sm">
          <Table>
            <TableHeader className="bg-gray-50/80">
              <TableRow className="hover:bg-transparent border-gray-200/60">
                <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-6 h-12">Job Ref & Dates</TableHead>
                <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12">Specs & Category</TableHead>
                <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12">Artisan</TableHead>
                <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12">Weights & Items</TableHead>
                <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12 text-center">Status</TableHead>
                <TableHead className="text-[11px] font-bold uppercase text-blue-700 tracking-widest px-4 h-12 text-right">Payout</TableHead>
                <TableHead className="w-[60px] h-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bags.map((job) => (
                <TableRow 
                  key={job.id} 
                  className="hover:bg-gray-50/50 transition-colors border-b border-gray-100 last:border-0 cursor-pointer group"
                  onClick={() => router.push(`/manufacturing/job-bags/${job.id}`)}
                >
                  <TableCell className="px-6 py-4">
                     <div className="font-mono font-bold text-[14px] text-gray-900 tracking-tight group-hover:text-blue-600 transition-colors">{job.job_bag_number}</div>
                     <div className="text-[10px] text-gray-500 mt-1">
                       <span className="font-bold text-gray-400">Disp:</span> {job.issue_date ? format(new Date(job.issue_date), 'dd/MM/yy') : 'TBD'} <br/>
                       <span className="font-bold text-gray-400">Ret:</span> {job.expected_return_date ? format(new Date(job.expected_return_date), 'dd/MM/yy') : 'TBD'}
                     </div>
                  </TableCell>
                  <TableCell className="px-4">
                  <div className="flex flex-wrap gap-1">
  {(job.product_category || "N/A")
    .split(",")
    .map((cat: string) => cat.trim())
    .filter(Boolean)
    .map((cat: string) => (
      <Badge
        key={cat}
        variant="outline"
        className="text-[10px] font-bold bg-gray-50 text-gray-800 border-gray-200 px-1.5 py-0"
      >
        {cat}
      </Badge>
    ))}
</div>
                     <div className="text-[10px] text-gray-500 font-medium uppercase tracking-widest mt-0.5">SKU: {job.design_code}</div>
                  </TableCell>
                  <TableCell className="px-4">
                     <div className="flex items-center gap-2.5">
                       <div className="h-7 w-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"><User className="h-3.5 w-3.5" strokeWidth={1.5} /></div>
                       <span className="text-[13px] font-bold text-gray-700">{job.karigars?.full_name}</span>
                     </div>
                  </TableCell>
                  <TableCell className="px-4">
                     <div className={`font-mono text-[13px] font-bold ${job.isFinalWeight ? 'text-emerald-600' : 'text-amber-600'}`}>
                       {job.weight_used.toFixed(3)}g
                     </div>
                     <div className="text-[10px] font-bold text-gray-500 mt-0.5">
                       {job.receivedItems} <span className="font-medium text-gray-400">Recv</span> / {job.pendingItems} <span className="font-medium text-gray-400">Pend</span>
                     </div>
                  </TableCell>
                  <TableCell className="px-4 text-center">
                     {getStatusBadge(job.status, job.computedStatus)}
                  </TableCell>
                  <TableCell className="px-4 text-right">
                     <div className={`text-[14px] font-bold ${job.isFinalWeight ? 'text-emerald-600' : 'text-blue-700'}`}>
                       ₹ {job.payout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                     </div>
                     <div className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                       {job.rate_display}
                     </div>
                  </TableCell>
                  <TableCell className="px-4 text-right">
                     <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-gray-400 group-hover:bg-white group-hover:shadow-sm group-hover:text-gray-900 transition-all">
                       <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.5} />
                     </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* MOBILE CARD VIEW */}
        <div className="md:hidden space-y-3">
          {bags.map((job) => (
            <Card 
              key={job.id} 
              className="shadow-sm border-gray-200/60 overflow-hidden bg-white active:scale-[0.98] transition-transform rounded-2xl"
              onClick={() => router.push(`/manufacturing/job-bags/${job.id}`)}
            >
              <CardContent className="p-5 space-y-4">
                 <div className="flex justify-between items-start">
                    <div className="space-y-1">
                       <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest leading-none">Reference</p>
                       <p className="text-[15px] font-mono font-bold text-gray-900 mt-1">{job.job_bag_number}</p>
                       <div className="text-[10px] text-gray-500 mt-1">
                         <span className="font-bold">Disp:</span> {job.issue_date ? format(new Date(job.issue_date), 'dd/MM/yy') : 'TBD'} | <span className="font-bold">Ret:</span> {job.expected_return_date ? format(new Date(job.expected_return_date), 'dd/MM/yy') : 'TBD'}
                       </div>
                    </div>
                    {getStatusBadge(job.status, job.computedStatus)}
                 </div>

                 <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 flex justify-between items-center">
                    <div>
                      <div className="flex items-center gap-2.5">
                         <Briefcase className="h-[18px] w-[18px] text-gray-400" strokeWidth={1.5} />
                         <span className="text-[13px] font-bold text-gray-800">{job.product_category}</span>
                      </div>
                      <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mt-1 block">
                        {job.weight_used.toFixed(3)}g {job.isFinalWeight ? '(Actual)' : '(Est)'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className={`block text-sm font-bold ${job.isFinalWeight ? 'text-emerald-600' : 'text-blue-700'}`}>
                        ₹ {job.payout.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </span>
                      <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">{job.rate_display}</span>
                    </div>
                 </div>

                 <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                    <div className="flex flex-col gap-1.5">
                       <div className="flex items-center gap-2">
                         <div className="h-6 w-6 rounded-full bg-gray-200 flex items-center justify-center text-gray-500"><User className="h-3 w-3" strokeWidth={1.5} /></div>
                         <span className="font-bold text-gray-900">{job.karigars?.full_name}</span>
                       </div>
                       <span className="text-[10px] font-bold ml-8 text-gray-400">Items: {job.receivedItems} Recv / {job.pendingItems} Pend</span>
                    </div>
                    <ChevronRight className="h-5 w-5 text-gray-300" strokeWidth={1.5} />
                 </div>
              </CardContent>
            </Card>
          ))}
        </div>
        {/* PAGINATION CONTROLS */}
        {totalCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-gray-200/60 rounded-2xl px-4 py-3 shadow-sm">
            <div className="flex items-center gap-3 text-xs text-gray-500 font-medium">
              <span>
                Showing{" "}
                <strong className="text-gray-900">{(page - 1) * pageSize + 1}</strong>–
                <strong className="text-gray-900">{Math.min(page * pageSize, totalCount)}</strong> of{" "}
                <strong className="text-gray-900">{totalCount.toLocaleString("en-IN")}</strong>
              </span>
              <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                <SelectTrigger className="h-8 w-[90px] text-xs font-bold bg-gray-50 border-gray-200 rounded-lg">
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
                className="h-8 px-3 rounded-lg text-xs font-bold"
                disabled={page <= 1 || tableLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Prev
              </Button>
              <span className="text-xs font-mono font-bold text-gray-700 px-2">
                Page {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-3 rounded-lg text-xs font-bold"
                disabled={page >= totalPages || tableLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </>
    );
  };

  if (!appUser) return null;

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F9FA] font-sans">
      
      <header className="sticky top-0 z-40 w-full bg-white/80 backdrop-blur-md border-b border-gray-200/60 px-4 h-14 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3 overflow-hidden">
          <Link href="/dashboard">
            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-gray-100 text-gray-500 transition-colors">
              <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </Button>
          </Link>
          <Separator orientation="vertical" className="h-5 bg-gray-200" />
          <nav className="flex items-center gap-1.5 text-[13px] whitespace-nowrap overflow-hidden">
            <span className="text-gray-500 font-medium">Production</span>
            <ChevronRight className="h-3.5 w-3.5 text-gray-400" strokeWidth={1.5} />
            <span className="font-bold text-gray-900 tracking-tight">Karigar & Jobs</span>
          </nav>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar py-2 px-1">
          <Button variant="ghost" size="sm" className="h-9 px-3 text-[13px] font-bold text-gray-600 hover:text-blue-600 hover:bg-blue-50 relative shrink-0 rounded-xl transition-colors" onClick={() => setIsRestocksModalOpen(true)}>
            <div className="flex items-center"><Package className="h-[18px] w-[18px] sm:mr-2" strokeWidth={1.5} /> <span className="hidden sm:inline">Restocks</span></div>
            {pendingRestocks.length > 0 && <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold border-2 border-white shadow-sm z-10">{pendingRestocks.length}</span>}
          </Button>

          <Button variant="ghost" size="sm" className="h-9 px-3 text-[13px] font-bold text-gray-600 hover:text-purple-600 hover:bg-purple-50 relative shrink-0 rounded-xl transition-colors" onClick={() => setIsOrdersModalOpen(true)}>
            <div className="flex items-center"><Bell className="h-[18px] w-[18px] sm:mr-2" strokeWidth={1.5} /> <span className="hidden sm:inline">Store Requests</span></div>
            {pendingOrdersCount > 0 && (
  <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold border-2 border-white shadow-sm z-10">
    {pendingOrdersCount}
  </span>
)}
          </Button>

          <Button variant="ghost" size="sm" className="h-9 px-3 text-[13px] font-bold text-gray-600 hover:text-amber-600 hover:bg-amber-50 relative shrink-0 rounded-xl transition-colors" onClick={() => setIsRepairsModalOpen(true)}>
            <div className="flex items-center"><Wrench className="h-[18px] w-[18px] sm:mr-2" strokeWidth={1.5} /> <span className="hidden sm:inline">Repairs</span></div>
            {pendingRepairs.length > 0 && <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold border-2 border-white shadow-sm z-10">{pendingRepairs.length}</span>}
          </Button>

          <Separator orientation="vertical" className="h-5 mx-1.5 bg-gray-200 shrink-0 hidden sm:block" />
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-gray-500 shrink-0 hover:bg-gray-100" onClick={fetchData}>
            <RefreshCw className={`h-[18px] w-[18px] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          </Button>
        </div>
      </header>

      <main className="p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6 animate-in fade-in duration-500 pb-20">
        
        <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-200/60 flex flex-col md:flex-row justify-between md:items-center gap-4">
          <div className="space-y-1">
             <h1 className="text-xl font-bold tracking-tight text-gray-900">Karigar Pay & Workflow</h1>
             <p className="text-[13px] font-medium text-gray-500">Track artisan workloads and generate payroll based on received gold weight.</p>
          </div>
          
          <Sheet open={isOpen} onOpenChange={handleOpenSheet}>
            <SheetTrigger asChild>
              <Button className="h-10 px-6 font-bold text-[13px] shadow-sm bg-gray-900 text-white hover:bg-gray-800 rounded-xl w-full md:w-auto transition-all active:scale-95">
                <Plus className="mr-2 h-4 w-4" strokeWidth={2} /> New Job Bag
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-[450px] p-0 border-none shadow-2xl rounded-l-[24px]">
              <SheetHeader className="bg-gray-50/80 p-6 border-b border-gray-100">
                <SheetTitle className="text-lg font-bold text-gray-900">Initialize Job Bag</SheetTitle>
                <SheetDescription className="text-xs font-medium text-gray-500 mt-1">Assign metal weights and design targets to a Karigar.</SheetDescription>
              </SheetHeader>
              
              <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(100vh-140px)] custom-scrollbar">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest flex justify-between">
                      <span>Unique Ref #</span>
                      <button type="button" onClick={generateJobRef} className="text-blue-600 flex items-center hover:text-blue-700 transition-colors">
                        <Wand2 className="w-3 h-3 mr-1" /> Auto
                      </button>
                    </Label>
                    <Input className="h-10 text-sm font-mono font-bold border-gray-200/60 bg-gray-50 rounded-xl" value={form.job_bag_number} onChange={(e) => setForm({ ...form, job_bag_number: e.target.value })} />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">
                        Item Categories (Select 1 or more) *
                      </Label>
                      {selectedCategories.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedCategories([])}
                          className="text-[10px] font-bold text-red-500 hover:text-red-700"
                        >
                          Clear ({selectedCategories.length})
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-gray-50 border border-gray-200/60">
                      {STANDARD_CATEGORIES.map((c) => {
                        const isSelected = selectedCategories.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => toggleCategory(c)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ${
                              isSelected
                                ? "bg-gray-900 text-white border-gray-900 shadow-sm"
                                : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 inline mr-1 -mt-0.5" />}
                            {c}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-1.5">
                      <Input
                        className="h-9 text-xs bg-white border-gray-200 rounded-xl"
                        placeholder="Add custom category (e.g. MANGALSUTRA)..."
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomCategory();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 px-3 rounded-xl text-xs font-bold shrink-0"
                        onClick={addCustomCategory}
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Add
                      </Button>
                    </div>

                    {selectedCategories.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {selectedCategories.map((cat) => (
                          <Badge
                            key={cat}
                            variant="secondary"
                            className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold px-2 py-0.5 cursor-pointer"
                            onClick={() => toggleCategory(cat)}
                            title="Click to remove"
                          >
                            {cat} ×
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Design ID</Label>
                    {!showCustomDesign ? (
                      <Select value={form.design_code} onValueChange={(v) => {
                        if (v === 'Other') { setShowCustomDesign(true); setForm({ ...form, design_code: '' }); }
                        else { setForm({ ...form, design_code: v }); }
                      }}>
                        <SelectTrigger className="h-10 rounded-xl border-gray-200/60 bg-gray-50 text-sm"><SelectValue placeholder="Design..." /></SelectTrigger>
                        <SelectContent className="rounded-xl p-1">
                          {STANDARD_DESIGNS.map(d => <SelectItem key={d} value={d} className="py-2 text-sm">{d}</SelectItem>)}
                          <SelectItem value="Other" className="py-2 text-sm font-bold text-blue-600">Other / Custom</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="flex gap-1.5 h-10">
                        <Input className="h-10 text-sm font-mono border-blue-200 rounded-xl" placeholder="Custom ID..." value={form.design_code} onChange={(e) => setForm({ ...form, design_code: e.target.value })} />
                        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-xl" onClick={() => setShowCustomDesign(false)}><ArrowLeft className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </div>

                  <Separator className="bg-gray-100" />

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Est. Gold (g)</Label>
                      <Input type="number" step="0.001" className="h-10 text-sm font-bold border-gray-200/60 bg-gray-50 rounded-xl" value={form.gold_expected_weight_g} onChange={(e) => setForm({ ...form, gold_expected_weight_g: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Est. Diamond (ct)</Label>
                      <Input type="number" step="0.01" className="h-10 text-sm font-bold border-gray-200/60 bg-gray-50 rounded-xl" value={form.diamond_expected_weight_cts} onChange={(e) => setForm({ ...form, diamond_expected_weight_cts: e.target.value })} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Target Karigar</Label>
                    <Select onValueChange={(v) => setForm({ ...form, karigar_id: v })}>
                      <SelectTrigger className="h-10 rounded-xl border-gray-200/60 bg-gray-50 text-sm font-bold"><SelectValue placeholder="Identify Karigar..." /></SelectTrigger>
                      <SelectContent className="rounded-xl p-1">
                        {karigars.map((k) => <SelectItem key={k.id} value={k.id} className="py-2.5 text-sm font-bold">{k.full_name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Dispatch Date</Label>
                      <Input type="date" className="h-10 text-[13px] font-bold border-gray-200/60 bg-gray-50 rounded-xl px-3" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Expected Return</Label>
                      <Input type="date" className="h-10 text-[13px] font-bold border-gray-200/60 bg-gray-50 rounded-xl px-3" value={form.expected_return_date} onChange={(e) => setForm({ ...form, expected_return_date: e.target.value })} />
                    </div>
                  </div>
                </div>
              </div>
              <SheetFooter className="p-5 bg-white border-t border-gray-100">
                 <Button className="w-full h-11 font-bold text-[13px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white" onClick={handleCreate} disabled={isCreating}>
                   {isCreating ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                   Generate Job Bag
                 </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>

        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <div className="p-5 rounded-2xl border border-gray-200/60 bg-white shadow-sm flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 flex items-center mb-1"><HardHat className="w-3.5 h-3.5 mr-1.5" /> Active Artisans</p>
            <p className="text-2xl font-bold tracking-tight text-gray-900">{karigarLedgers.length}</p>
          </div>
          <div className="p-5 rounded-2xl border border-amber-100 bg-amber-50/50 shadow-sm flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-600 flex items-center mb-1"><Scale className="w-3.5 h-3.5 mr-1.5" /> Pending Gold</p>
            <p className="text-2xl font-bold tracking-tight text-amber-700">{totalPendingGrams.toFixed(2)} <span className="text-sm font-bold text-amber-600/50">g</span></p>
          </div>
          <div className="p-5 rounded-2xl border border-blue-100 bg-blue-50/50 shadow-sm flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600 flex items-center mb-1"><Package className="w-3.5 h-3.5 mr-1.5" /> Active Job Bags</p>
            <p className="text-2xl font-bold tracking-tight text-blue-700">{activeBagsCount}</p>
          </div>
          <div className="p-5 rounded-2xl border border-indigo-100 bg-indigo-50/50 shadow-sm flex flex-col justify-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 flex items-center mb-1"><Banknote className="w-3.5 h-3.5 mr-1.5" /> Est. Payouts Owed</p>
            <p className="text-2xl font-bold tracking-tight text-indigo-700">₹ {totalPendingPayout.toLocaleString('en-IN')}</p>
          </div>
        </div>

        <div className="bg-white p-3 rounded-2xl border border-gray-200/60 shadow-sm flex flex-col xl:flex-row gap-3">
          <div className="relative flex-1 group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
            <Input
              placeholder="Search by Job ID, Category, or Design..."
              className="pl-9 h-10 text-[13px] bg-gray-50 border-transparent focus-visible:bg-white focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/20 rounded-xl transition-all font-bold"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap md:flex-nowrap items-center gap-2">
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1 rounded-xl border border-gray-100 w-full md:w-auto">
              <User className="w-[18px] h-[18px] text-gray-400 ml-1.5" strokeWidth={1.5} />
              <Select value={karigarFilter} onValueChange={setKarigarFilter}>
                <SelectTrigger className="h-8 border-none bg-transparent shadow-none text-xs font-bold text-gray-700 w-full md:w-[160px] focus:ring-0">
                  <SelectValue placeholder="All Karigars" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-lg border-gray-100 p-1">
                  <SelectItem value="all" className="text-xs font-bold text-blue-600 rounded-lg py-2">All Karigars</SelectItem>
                  {karigars.map(k => <SelectItem key={k.id} value={k.id} className="text-xs font-bold rounded-lg py-2">{k.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1 rounded-xl border border-gray-100 w-full md:w-auto">
              <Filter className="w-[18px] h-[18px] text-gray-400 ml-1.5" strokeWidth={1.5} />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 border-none bg-transparent shadow-none text-xs font-bold text-gray-700 w-full md:w-[150px] focus:ring-0">
                  <SelectValue placeholder="Lifecycle Filter" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-lg border-gray-100 p-1">
                  <SelectItem value="all" className="text-xs font-bold text-blue-600 rounded-lg py-2">All Statuses</SelectItem>
                  <SelectItem value="awaiting_issue" className="text-xs font-bold rounded-lg py-2">Awaiting Issue</SelectItem>
                  <SelectItem value="in_progress" className="text-xs font-bold rounded-lg py-2">Under Fabrication</SelectItem>
                  <SelectItem value="partially_received" className="text-xs font-bold rounded-lg py-2">Partially Received</SelectItem>
                  <SelectItem value="completed" className="text-xs font-bold rounded-lg py-2">Audit Ready / Completed</SelectItem>
                  <SelectItem value="closed" className="text-xs font-bold rounded-lg py-2">Archived / History</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="w-full space-y-4">
          <TabsList className="bg-gray-100/50 border border-gray-200/50 rounded-xl h-12 px-1 flex w-full max-w-max overflow-x-auto custom-scrollbar">
            <TabsTrigger value="bags" className="rounded-lg px-6 text-xs font-bold uppercase tracking-widest data-[state=active]:bg-white data-[state=active]:shadow-sm">Active Job Bags</TabsTrigger>
            <TabsTrigger value="ledgers" className="rounded-lg px-6 text-xs font-bold uppercase tracking-widest data-[state=active]:bg-white data-[state=active]:shadow-sm">Karigar Ledger</TabsTrigger>
            <TabsTrigger value="history" className="rounded-lg px-6 text-xs font-bold uppercase tracking-widest data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm">
              <History className="w-3.5 h-3.5 mr-2" /> History & Settled
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ledgers" className="m-0">
            <div className="bg-white border border-gray-200/60 rounded-2xl overflow-hidden shadow-sm">
              <Table>
                <TableHeader className="bg-gray-50/80">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-6 h-12">Karigar Name</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12 text-center">Active Bags</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-gray-500 tracking-widest px-4 h-12 text-center">Base Rate</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-amber-600 tracking-widest px-4 h-12 text-right">WIP Gold</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-emerald-600 tracking-widest px-4 h-12 text-right">Ready Gold</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase text-indigo-700 tracking-widest px-6 h-12 text-right">Est. Payout</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {karigarLedgers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-xs font-bold text-gray-400 uppercase tracking-widest">No active Karigar work found</TableCell>
                    </TableRow>
                  ) : (
                    karigarLedgers.map((k) => (
                      <TableRow key={k.id} className="hover:bg-gray-50/50 transition-colors border-b border-gray-100">
                        <TableCell className="px-6 py-4">
                           <div className="flex items-center gap-3">
                             <div className="h-8 w-8 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600"><User className="h-4 w-4" strokeWidth={2} /></div>
                             <span className="text-sm font-bold text-gray-900">{k.full_name}</span>
                           </div>
                        </TableCell>
                        <TableCell className="px-4 text-center">
                          <Badge variant="secondary" className="font-mono bg-gray-100">{k.activeJobs}</Badge>
                        </TableCell>
                        <TableCell className="px-4 text-center font-mono text-xs text-gray-600 font-bold">
                          ₹ {k.rate} <span className="text-[9px] uppercase tracking-widest text-gray-400">/{k.laborType === 'per_piece' || k.laborType === 'fixed' ? 'pc' : 'g'}</span>
                        </TableCell>
                        <TableCell className="px-4 text-right font-mono text-[13px] font-bold text-amber-600">
                          {k.pendingWeight > 0 ? `${k.pendingWeight.toFixed(2)} g` : '-'}
                        </TableCell>
                        <TableCell className="px-4 text-right font-mono text-[13px] font-bold text-emerald-600">
                          {k.readyWeight > 0 ? `${k.readyWeight.toFixed(2)} g` : '-'}
                        </TableCell>
                        <TableCell className="px-6 text-right font-mono text-[15px] font-bold text-indigo-700 bg-indigo-50/30">
                          ₹ {k.estimatedPay.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="bags" className="m-0 space-y-4">
            {renderJobBagTable(enrichedPagedBags)}
          </TabsContent>

          <TabsContent value="history" className="m-0 space-y-4">
             {renderJobBagTable(enrichedPagedBags, true)}
          </TabsContent>
        </Tabs>

      </main>

      {/* [The REST of your modal UI code for routing stays identical...] */}
      {/* Restocks Modal */}
      <Dialog open={isRestocksModalOpen} onOpenChange={setIsRestocksModalOpen}>
        <DialogContent className="sm:max-w-[550px] p-0 border-none shadow-2xl rounded-2xl bg-white overflow-hidden">
          <DialogHeader className="bg-blue-50/50 p-6 border-b border-blue-100/50">
            <DialogTitle className="text-lg font-bold text-blue-900 flex items-center gap-2.5">
              <Package className="w-5 h-5 text-blue-600" strokeWidth={2} /> Pending Branch Restocks
            </DialogTitle>
            <DialogDescription className="text-xs font-bold text-blue-700/70 mt-1.5">
              Select an internal branch indent to route to a Job Bag.
            </DialogDescription>
          </DialogHeader>

          <div className="p-0 max-h-[400px] overflow-y-auto custom-scrollbar bg-gray-50">
            {pendingRestocks.length === 0 ? (
              <div className="p-10 text-center text-gray-400 text-[13px] font-bold">
                No pending restock indents from branches.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {pendingRestocks.map(restock => (
                  <div 
                    key={restock.id} 
                    onClick={() => setSelectedRestock(restock)}
                    className={`p-5 cursor-pointer transition-all ${selectedRestock?.id === restock.id ? 'bg-blue-50/50 border-l-4 border-blue-500' : 'bg-white hover:bg-gray-50 border-l-4 border-transparent'}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-mono font-bold text-[13px] text-gray-900">{restock.sku_reference}</span>
                      <Badge className="bg-blue-100 text-blue-700 border-blue-200 text-[9px] uppercase tracking-widest font-bold px-2">{restock.warehouses?.name}</Badge>
                    </div>
                    <div className="text-[13px] font-bold text-gray-700">Quantity: {restock.quantity}</div>
                    
                    <div className="text-xs text-gray-500 mt-1.5 flex flex-col gap-1 font-bold">
                      <span>Requested on: <span className="font-bold text-gray-700">{restock.created_at ? format(new Date(restock.created_at), 'dd MMM yyyy') : 'N/A'}</span></span>
                      {restock.required_by_date && <span>Required by: <span className="font-bold text-gray-700">{format(new Date(restock.required_by_date), 'dd MMM yyyy')}</span></span>}
                      {restock.remarks && <span className="italic text-gray-500 mt-1 bg-gray-50 p-2 rounded-md border border-gray-100">"{restock.remarks}"</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedRestock && (
            <div className="p-5 sm:p-6 bg-white border-t border-gray-200 space-y-5 animate-in fade-in slide-in-from-bottom-2">
              <div className="space-y-2">
                <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Route to Job Bag</Label>
                <Select value={routingBagId} onValueChange={setRoutingBagId}>
                  <SelectTrigger className="h-11 rounded-xl border-gray-200/60 bg-gray-50 text-[13px] font-bold focus:ring-blue-500/20 focus:border-blue-500 shadow-sm transition-all hover:bg-gray-100">
                    <SelectValue placeholder="Select target Job Bag..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-lg border-gray-100 p-1">
                    <SelectItem value="new" className="font-bold text-blue-600 rounded-lg py-2 focus:bg-blue-50 focus:text-blue-700">
                      + Create New Job Bag
                    </SelectItem>
                    <Separator className="my-1 bg-gray-100" />
                    {jobBags.filter(j => j.status !== 'completed').map(bag => (
                      <SelectItem key={bag.id} value={bag.id} className="font-bold text-gray-700 rounded-lg py-2 focus:bg-gray-50">
                        Attach to {bag.job_bag_number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-3 pt-2">
                <Button variant="outline" className="flex-1 h-11 rounded-xl text-xs font-bold uppercase tracking-widest text-gray-500 border-gray-200 hover:bg-gray-100 transition-colors" onClick={() => {setSelectedRestock(null); setIsRestocksModalOpen(false)}}>Cancel</Button>
                <Button 
                  onClick={() => handleRouteItem('restock')}
                  disabled={isRouting}
                  className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-widest shadow-sm transition-colors"
                >
                  {isRouting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Route Indent
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isRepairsModalOpen} onOpenChange={setIsRepairsModalOpen}>
        <DialogContent className="sm:max-w-[550px] p-0 border-none shadow-2xl rounded-2xl bg-white overflow-hidden">
          <DialogHeader className="bg-amber-50/50 p-6 border-b border-amber-100/50">
            <DialogTitle className="text-lg font-bold text-amber-900 flex items-center gap-2.5">
              <Wrench className="w-5 h-5 text-amber-600" strokeWidth={2} /> Pending Store Repairs
            </DialogTitle>
            <DialogDescription className="text-xs font-bold text-amber-700/70 mt-1.5">
              Select a repair ticket to assign it to an active Job Bag.
            </DialogDescription>
          </DialogHeader>

          <div className="p-0 max-h-[400px] overflow-y-auto custom-scrollbar bg-gray-50">
            {pendingRepairs.length === 0 ? (
              <div className="p-10 text-center text-gray-400 text-[13px] font-bold">
                No pending repairs waiting at HQ.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {pendingRepairs.map(rep => (
                  <div 
                    key={rep.id} 
                    onClick={() => setSelectedRepair(rep)}
                    className={`p-5 cursor-pointer transition-all ${selectedRepair?.id === rep.id ? 'bg-amber-50/50 border-l-4 border-amber-500' : 'bg-white hover:bg-gray-50 border-l-4 border-transparent'}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-mono font-bold text-[13px] text-gray-900">{rep.ticket_number}</span>
                      <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[9px] uppercase tracking-widest font-bold px-2">{rep.origin?.name}</Badge>
                    </div>
                    <div className="text-[13px] font-bold text-gray-800">{rep.item_description}</div>
                    
                    <div className="text-xs text-gray-500 mt-1.5 flex flex-col gap-1 font-bold">
                      <span>Logged on: <span className="font-bold text-gray-700">{rep.created_at ? format(new Date(rep.created_at), 'dd MMM yyyy') : 'N/A'}</span></span>
                      <span>Recv. Weight: <span className="font-bold text-gray-700">{rep.gross_weight_g}g</span> • {rep.purity}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedRepair && (
            <div className="p-5 sm:p-6 bg-white border-t border-gray-200 space-y-5 animate-in fade-in slide-in-from-bottom-2">
              <div className="space-y-2">
                <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Route to Job Bag</Label>
                <Select value={routingBagId} onValueChange={setRoutingBagId}>
                  <SelectTrigger className="h-11 rounded-xl border-gray-200/60 bg-gray-50 text-[13px] font-bold focus:ring-amber-500/20 focus:border-amber-500 shadow-sm transition-all hover:bg-gray-100">
                    <SelectValue placeholder="Select target Job Bag..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-lg border-gray-100 p-1">
                    <SelectItem value="new" className="font-bold text-amber-600 rounded-lg py-2 focus:bg-amber-50 focus:text-amber-700">
                      + Create New Job Bag
                    </SelectItem>
                    <Separator className="my-1 bg-gray-100" />
                    {jobBags.filter(j => j.status !== 'completed').map(bag => (
                      <SelectItem key={bag.id} value={bag.id} className="font-bold text-gray-700 rounded-lg py-2 focus:bg-gray-50">
                        Attach to {bag.job_bag_number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-3 pt-2">
                <Button variant="outline" className="flex-1 h-11 rounded-xl text-xs font-bold uppercase tracking-widest text-gray-500 border-gray-200 hover:bg-gray-100 transition-colors" onClick={() => {setSelectedRepair(null); setIsRepairsModalOpen(false)}}>Cancel</Button>
                <Button 
                  onClick={() => handleRouteItem('repair')}
                  disabled={isRouting}
                  className="flex-1 h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs uppercase tracking-widest shadow-sm transition-colors"
                >
                  {isRouting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Route Repair
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isOrdersModalOpen} onOpenChange={(open) => {
        setIsOrdersModalOpen(open);
        if (!open) setSelectedOrder(null);
      }}>
        <DialogContent className="sm:max-w-4xl w-[95vw] p-0 border-none shadow-2xl rounded-2xl bg-white overflow-hidden flex flex-col max-h-[85vh] top-[53%] z-[60]">
          
          {/* HEADER */}
          <DialogHeader className="bg-purple-50/70 px-6 py-4 border-b border-purple-100 shrink-0">
            <div className="flex items-center justify-between pr-6">
              <div>
                <DialogTitle className="text-lg font-bold text-purple-950 flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-purple-600" strokeWidth={2} />
                  Pending Store Requests
                  <Badge className="bg-purple-600 text-white text-[10px] font-mono px-2 py-0.5">
                    {pendingOrdersCount}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs font-medium text-purple-700/80 mt-1">
                  Filter, inspect, and route branch custom orders into active or new Job Bags.
                </DialogDescription>
              </div>
              <Button variant="outline" size="sm" className="h-8 text-xs bg-white border-purple-200 text-purple-700" onClick={fetchPendingOrders}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${ordersLoading ? "animate-spin" : ""}`} /> Refresh
              </Button>
            </div>
          </DialogHeader>

          {/* SMART FILTER BAR */}
          <div className="px-6 py-3 bg-white border-b border-gray-100 flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <Input
                placeholder="Search Order #, Design Ref, Category..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="pl-8 h-9 text-xs font-medium bg-gray-50 border-gray-200 rounded-xl"
              />
            </div>

            <Select value={orderBranchFilter} onValueChange={setOrderBranchFilter}>
              <SelectTrigger className="h-9 w-[160px] text-xs font-semibold bg-gray-50 border-gray-200 rounded-xl">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-bold text-purple-600">All Branches</SelectItem>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={w.id} className="text-xs font-medium">{w.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={orderCategoryFilter} onValueChange={setOrderCategoryFilter}>
              <SelectTrigger className="h-9 w-[150px] text-xs font-semibold bg-gray-50 border-gray-200 rounded-xl">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs font-bold text-purple-600">All Categories</SelectItem>
                {STANDARD_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c} className="text-xs font-medium">{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={orderSort} onValueChange={(v: "asc" | "desc") => setOrderSort(v)}>
              <SelectTrigger className="h-9 w-[135px] text-xs font-semibold bg-gray-50 border-gray-200 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="asc" className="text-xs font-medium">Oldest First (FIFO)</SelectItem>
                <SelectItem value="desc" className="text-xs font-medium">Newest First</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* SPLIT-PANE BODY */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden min-h-[380px]">
            
            {/* LEFT PANE: PAGINATED LIST */}
            <div className="md:col-span-7 flex flex-col border-r border-gray-100 bg-gray-50/50 overflow-hidden">
              <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-gray-100">
                {ordersLoading ? (
                  <div className="p-6 space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-20 w-full rounded-xl bg-white" />
                    ))}
                  </div>
                ) : pendingOrders.length === 0 ? (
                  <div className="p-12 text-center text-gray-400 text-xs font-bold uppercase tracking-widest">
                    No matching store requests found
                  </div>
                ) : (
                  pendingOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className={`p-4 cursor-pointer transition-all border-l-4 ${
                          isSelected
                            ? "bg-purple-50/80 border-purple-600"
                            : "bg-white hover:bg-gray-50 border-transparent"
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-xs text-gray-900">{order.order_number}</span>
                            <Badge variant="outline" className="text-[9px] uppercase font-bold bg-gray-50 text-gray-600 border-gray-200">
                              {order.item_category || "Custom"}
                            </Badge>
                          </div>
                          <Badge className="bg-purple-100 text-purple-700 border-purple-200 text-[9px] uppercase tracking-wider font-bold px-2">
                            {order.origin?.name || "Branch"}
                          </Badge>
                        </div>

                        <div className="text-xs font-bold text-gray-800 truncate">{order.design_reference || "No Design Ref"}</div>

                        <div className="flex items-center justify-between text-[11px] text-gray-500 mt-2">
                          <span className="font-mono">
                            <strong className="text-gray-700">{order.expected_gold_g || "TBD"}g</strong> Gold •{" "}
                            <strong className="text-gray-700">{order.expected_diamond_cts || "TBD"}ct</strong> Dia
                          </span>
                          <span className="text-[10px] font-medium text-gray-400">
                            {order.created_at ? format(new Date(order.created_at), "dd MMM yyyy") : "N/A"}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* PAGINATION FOOTER */}
              <div className="px-4 py-2.5 bg-white border-t border-gray-200 flex items-center justify-between shrink-0">
                <span className="text-[11px] font-medium text-gray-500">
                  Page <strong className="text-gray-900">{orderPage}</strong> of{" "}
                  <strong className="text-gray-900">{orderTotalPages}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px] font-bold rounded-lg"
                    disabled={orderPage <= 1 || ordersLoading}
                    onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-0.5" /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px] font-bold rounded-lg"
                    disabled={orderPage >= orderTotalPages || ordersLoading}
                    onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* RIGHT PANE: SELECTED ORDER SPECS & ROUTING */}
            <div className="md:col-span-5 p-5 bg-white flex flex-col justify-between overflow-y-auto">
              {!selectedOrder ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-gray-400">
                  <Package className="w-10 h-10 mb-3 text-gray-200" strokeWidth={1.5} />
                  <p className="text-xs font-bold uppercase tracking-widest text-gray-500">Select a Request</p>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Click any store order on the left to inspect its specs and route it to a Job Bag.
                  </p>
                </div>
              ) : (
                <div className="space-y-5 flex-1 flex flex-col">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-purple-600">Selected Order</span>
                      <span className="text-[10px] font-mono text-gray-400">
                        {selectedOrder.created_at ? format(new Date(selectedOrder.created_at), "dd MMM yyyy") : ""}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-purple-50/50 border border-purple-100 space-y-1.5">
                      <div className="font-mono font-bold text-sm text-gray-900">{selectedOrder.order_number}</div>
                      <div className="text-xs font-bold text-purple-900">{selectedOrder.design_reference || "Standard Design"}</div>
                      <div className="text-[11px] text-gray-600">
                        Branch: <strong>{selectedOrder.origin?.name || "N/A"}</strong> • Category: <strong>{selectedOrder.item_category || "N/A"}</strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <span className="text-[9px] font-bold uppercase text-gray-400 block">Expected Gold</span>
                        <span className="font-mono font-bold text-sm text-gray-900">{selectedOrder.expected_gold_g || "TBD"} g</span>
                      </div>
                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <span className="text-[9px] font-bold uppercase text-gray-400 block">Expected Diamond</span>
                        <span className="font-mono font-bold text-sm text-gray-900">{selectedOrder.expected_diamond_cts || "TBD"} ct</span>
                      </div>
                    </div>
                  </div>

                  <Separator className="bg-gray-100" />

                  <div className="space-y-2 mt-auto">
                    <Label className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Route to Job Bag</Label>
                    <Select value={routingBagId} onValueChange={setRoutingBagId}>
                      <SelectTrigger className="h-10 rounded-xl border-gray-200 bg-gray-50 text-xs font-bold">
                        <SelectValue placeholder="Select target Job Bag..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-[240px]">
                        <SelectItem value="new" className="font-bold text-purple-600 py-2">
                          + Create New Job Bag
                        </SelectItem>
                        <Separator className="my-1 bg-gray-100" />
                        {jobBags.filter((j) => j.status !== "completed").map((bag) => (
                          <SelectItem key={bag.id} value={bag.id} className="font-bold text-gray-700 py-2 text-xs">
                            Attach to {bag.job_bag_number} ({bag.product_category})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <div className="flex gap-2.5 pt-3">
                      <Button
                        variant="outline"
                        className="flex-1 h-10 rounded-xl text-xs font-bold uppercase tracking-wider text-gray-500"
                        onClick={() => setSelectedOrder(null)}
                      >
                        Clear
                      </Button>
                      <Button
                        onClick={() => handleRouteItem("order")}
                        disabled={isRouting}
                        className="flex-1 h-10 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs uppercase tracking-wider shadow-sm"
                      >
                        {isRouting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                        Process Order
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}