"use client"

import React, { useState } from 'react'
import { Hammer, X, Search, AlertCircle, CheckCircle2, Loader2, IndianRupee, Store, Box, Plus, Minus, Trash2, Link as LinkIcon, Globe } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabaseClient'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

const ORNAMENT_TYPES = [
  'LADIES RING', 'GENTS RING', 'BRACELET', 'TANMANIA', 
  'PENDANT', 'TOPS', 'NECKLACE', 'PENDANT WITH CHAIN', 'TANMANIA WITH CHAIN'
]

export interface SelectedPackaging {
  id: string;
  item_name: string;
  quantity: number;
  stock_count: number;
}

interface CustomOrderFormProps {
  details: {
    design_reference: string;
    item_category: string;
    metal_type: string;
    expected_gold_g: string;
    expected_diamond_cts: string;
    estimated_value: string;
    advance_paid: string;
    size: string; 
    delivery_date: string;
  }
  setDetails: (details: any) => void
  currentLocationId?: string 
  onAddToBill?: (finalItemData: any) => void 
  voucherAmount?: number 

  availablePackaging?: any[]
  selectedPackaging?: SelectedPackaging[]
  onAddPackaging?: (packId: string) => void
  onRemovePackaging?: (packId: string) => void
  onUpdatePackagingQty?: (packId: string, qty: number) => void
}

export function CustomOrderForm({ 
  details, 
  setDetails, 
  currentLocationId, 
  onAddToBill, 
  voucherAmount = 0,
  availablePackaging = [],
  selectedPackaging = [],
  onAddPackaging,
  onRemovePackaging,
  onUpdatePackagingQty 
}: CustomOrderFormProps) {
  const [activeTab, setActiveTab] = useState<'new' | 'pickup'>('new')
  const [isCustomCategory, setIsCustomCategory] = useState(false)

  // Pickup Tab State
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [foundOrder, setFoundOrder] = useState<any>(null)

  // Link Store Item State
  const [linkBarcode, setLinkBarcode] = useState('')
  const [isLinking, setIsLinking] = useState(false)
  const [isUnlinking, setIsUnlinking] = useState(false)

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDetails({ ...details, [e.target.name]: e.target.value })
  }

  const requiresSize = details?.item_category === 'LADIES RING' || details?.item_category === 'GENTS RING';

  const handleSearchOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanQuery = searchQuery.trim()
    if (!cleanQuery) return

    setIsSearching(true)
    setSearchError('')
    setFoundOrder(null)
    setLinkBarcode('')

    try {
      // 1. Try Custom Orders first
      const { data: orderData } = await supabase
        .from('custom_orders')
        .select('*')
        .eq('order_number', cleanQuery)
        .maybeSingle()

      if (orderData) {
        const { data: invData } = await supabase
          .from('inventory_items')
          .select('id, barcode, mrp, warehouse_id, status, net_weight_g, gross_weight_g, total_stone_weight_cts, item_category, metal_type, purity_karat')
          .eq('custom_order_id', orderData.id)
          .maybeSingle()

        setFoundOrder({ 
          ...orderData, 
          source: 'custom',
          inventory: invData || null 
        })
        return
      }

      // 2. Fallback: Search E-Commerce Orders directly by order_number
      const { data: ecomOrder } = await supabase
        .from('ecommerce_orders')
        .select(`
          *,
          customer:customers(id, full_name, phone),
          items:ecommerce_order_items(
            quantity,
            total_price,
            product:ecommerce_products(title, sku_reference)
          )
        `)
        .eq('order_number', cleanQuery)
        .maybeSingle()

      if (!ecomOrder) {
        setSearchError('Order not found in Custom Orders or E-Commerce Orders. Please check the number.')
        return
      }

      let invData = null
      if (ecomOrder.linked_inventory_item_id) {
        const { data } = await supabase
          .from('inventory_items')
          .select('id, barcode, mrp, warehouse_id, status, net_weight_g, gross_weight_g, total_stone_weight_cts, item_category, metal_type, purity_karat')
          .eq('id', ecomOrder.linked_inventory_item_id)
          .maybeSingle()
        invData = data || null
      } else if (ecomOrder.linked_custom_order_id) {
        const { data } = await supabase
          .from('inventory_items')
          .select('id, barcode, mrp, warehouse_id, status, net_weight_g, gross_weight_g, total_stone_weight_cts, item_category, metal_type, purity_karat')
          .eq('custom_order_id', ecomOrder.linked_custom_order_id)
          .maybeSingle()
        invData = data || null
      }

      const firstItem = ecomOrder.items?.[0]?.product
      setFoundOrder({
        id: ecomOrder.linked_custom_order_id || ecomOrder.id,
        ecommerce_order_id: ecomOrder.id,
        order_number: ecomOrder.order_number,
        design_reference: firstItem?.sku_reference || 'E-COMMERCE',
        item_category: firstItem?.title || 'Online Order',
        advance_paid: Number(ecomOrder.total_amount || ecomOrder.final_total || 0),
        voucher_amount: Number(ecomOrder.discount_amount || 0),
        customer_name: ecomOrder.customer?.full_name || ecomOrder.customer_name || 'Online Guest',
        customer_phone: ecomOrder.customer?.phone || ecomOrder.customer_phone || '',
        source: 'ecommerce',
        inventory: invData,
      })
    } catch (err: any) {
      setSearchError('An error occurred while fetching the order.')
    } finally {
      setIsSearching(false)
    }
  }

  const handleLinkExistingItem = async () => {
    if (!linkBarcode.trim() || !foundOrder) return
    setIsLinking(true)

    try {
      const { data: invData, error: fetchErr } = await supabase
        .from('inventory_items')
        .select('id, barcode, mrp, warehouse_id, status, net_weight_g, gross_weight_g, total_stone_weight_cts, item_category, metal_type, purity_karat')
        .eq('barcode', linkBarcode.trim())
        .single()

      if (fetchErr || !invData) {
        toast.error("Item not found in inventory. Please check the tag number.")
        setIsLinking(false)
        return
      }

      if (invData.status !== 'in_stock' && invData.status !== 'reserved') {
        toast.error(`Cannot link this item. Current status is '${invData.status.replace('_', ' ')}'.`)
        setIsLinking(false)
        return
      }

      if (foundOrder.source === 'ecommerce' && foundOrder.ecommerce_order_id) {
        const { error: ecomErr } = await supabase
          .from('ecommerce_orders')
          .update({ linked_inventory_item_id: invData.id })
          .eq('id', foundOrder.ecommerce_order_id)
        if (ecomErr) throw ecomErr
      } else {
        const { error: updateErr } = await supabase
          .from('inventory_items')
          .update({ custom_order_id: foundOrder.id })
          .eq('id', invData.id)
        if (updateErr) throw updateErr
      }

      setFoundOrder({ ...foundOrder, inventory: invData })
      toast.success("Store item successfully linked to order!")
      setLinkBarcode('')

    } catch (err: any) {
      toast.error(err.message || 'Failed to link item.')
    } finally {
      setIsLinking(false)
    }
  }

  const handleUnlinkItem = async () => {
    if (!foundOrder?.inventory?.id) return
    if (!confirm("Are you sure you want to unlink this item? It will be removed from this order.")) return;

    setIsUnlinking(true)

    try {
      if (foundOrder.source === 'ecommerce' && foundOrder.ecommerce_order_id) {
        const { error } = await supabase
          .from('ecommerce_orders')
          .update({ linked_inventory_item_id: null })
          .eq('id', foundOrder.ecommerce_order_id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('inventory_items')
          .update({ custom_order_id: null })
          .eq('id', foundOrder.inventory.id)
        if (error) throw error
      }

      setFoundOrder({ ...foundOrder, inventory: null })
      toast.success("Item unlinked successfully. You can now link a different item.")
    } catch (err: any) {
      toast.error(err.message || 'Failed to unlink item.')
    } finally {
      setIsUnlinking(false)
    }
  }

  return (
    <div className="flex-1 p-3 sm:p-4 custom-scrollbar flex flex-col h-full bg-slate-50/50">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 max-w-3xl mx-auto shadow-sm w-full">
        
        {/* HEADER & TAB SWITCHER */}
        <div className="border-b border-slate-100 pb-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#881798] flex items-center gap-1.5">
              <Hammer className="w-4 h-4" /> Store Requests & Pickups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Manage new custom orders or process final billing.</p>
          </div>

          <div className="flex bg-slate-100 p-1 rounded-lg self-start sm:self-auto shrink-0 border border-slate-200">
            <button 
              className={cn("px-3 py-1 text-xs font-bold rounded-md transition-all", activeTab === 'new' ? "bg-white text-[#881798] shadow-sm" : "text-slate-500 hover:text-slate-700")}
              onClick={() => setActiveTab('new')}
            >
              New Order
            </button>
            <button 
              className={cn("px-3 py-1 text-xs font-bold rounded-md transition-all", activeTab === 'pickup' ? "bg-white text-[#881798] shadow-sm" : "text-slate-500 hover:text-slate-700")}
              onClick={() => setActiveTab('pickup')}
            >
              Pickup / Final Bill
            </button>
          </div>
        </div>
        
        {/* TAB 1: NEW CUSTOM ORDER */}
        {activeTab === 'new' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Metal Type *</Label>
                <Select 
                  value={details?.metal_type || 'Gold'} 
                  onValueChange={(val) => setDetails({ ...details, metal_type: val })}
                >
                  <SelectTrigger className="h-9 text-sm border-slate-300 focus:ring-[#881798] font-bold">
                    <SelectValue placeholder="Metal..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Gold">Gold</SelectItem>
                    <SelectItem value="Silver">Silver</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Design Ref / Name *</Label>
                <Input 
                  name="design_reference"
                  placeholder="e.g. Vintage Ring" 
                  className="h-9 text-sm border-slate-300 focus-visible:ring-[#881798]" 
                  value={details?.design_reference || ''} 
                  onChange={handleInputChange} 
                />
              </div>
              
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Ornament Type *</Label>
                {!isCustomCategory ? (
                  <Select 
                    value={details?.item_category} 
                    onValueChange={(val) => {
                      if (val === 'Other') {
                        setIsCustomCategory(true)
                        setDetails({ ...details, item_category: '' })
                      } else {
                        setDetails({ ...details, item_category: val })
                      }
                    }}
                  >
                    <SelectTrigger className="h-9 text-sm border-slate-300 focus:ring-[#881798]">
                      <SelectValue placeholder="Select type..." />
                    </SelectTrigger>
                    <SelectContent>
                      {ORNAMENT_TYPES.map(type => (
                        <SelectItem key={type} value={type} className="text-sm">{type}</SelectItem>
                      ))}
                      <SelectItem value="Other" className="font-bold text-[#881798] text-sm">Other (Custom)</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Input 
                      name="item_category"
                      placeholder="Custom..." 
                      className="h-9 text-sm border-slate-300 focus-visible:ring-[#881798]" 
                      value={details?.item_category || ''} 
                      onChange={handleInputChange} 
                      autoFocus
                    />
                    <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => {
                      setIsCustomCategory(false)
                      setDetails({ ...details, item_category: '' })
                    }}>
                      <X className="w-4 h-4 text-slate-500" />
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* SIZE AND DELIVERY DATE FIELDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                    Size {requiresSize ? '*' : ''}
                  </Label>
                  {!requiresSize && <span className="text-[9px] text-slate-400 font-bold uppercase">Optional</span>}
                </div>
                <Input 
                  name="size"
                  placeholder="e.g. 14, 2.4, Adjustable" 
                  className={cn("h-9 text-sm border-slate-300 focus-visible:ring-[#881798]", requiresSize && !details?.size ? "border-red-300 focus-visible:ring-red-500" : "")} 
                  value={details?.size || ''} 
                  onChange={handleInputChange} 
                  required={requiresSize}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Target Delivery Date *</Label>
                <Input 
                  name="delivery_date"
                  type="date"
                  className="h-9 text-sm border-slate-300 focus-visible:ring-[#881798] text-slate-700" 
                  value={details?.delivery_date || ''} 
                  onChange={handleInputChange} 
                  required
                />
              </div>
            </div>

            {/* EXPECTED SPECS (OPTIONAL) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Expected {details?.metal_type === 'Silver' ? 'Silver' : 'Gold'} Wt.</Label>
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Optional</span>
                </div>
                <Input 
                  name="expected_gold_g"
                  placeholder="TBD / -" 
                  className="h-9 text-sm border-slate-300 focus-visible:ring-[#881798]" 
                  value={details?.expected_gold_g || ''} 
                  onChange={handleInputChange} 
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Expected Diamond Wt.</Label>
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Optional</span>
                </div>
                <Input 
                  name="expected_diamond_cts"
                  placeholder="TBD / -" 
                  className="h-9 text-sm border-slate-300 focus-visible:ring-[#881798]" 
                  value={details?.expected_diamond_cts || ''} 
                  onChange={handleInputChange} 
                />
              </div>
            </div>

            {/* FINANCIALS & MATH UI */}
            <div className="mt-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Estimated Base Value (₹)</Label>
                  <Input 
                    name="estimated_value"
                    type="number" 
                    placeholder="0" 
                    className="h-9 text-sm border-slate-300 font-semibold bg-white" 
                    value={details?.estimated_value || ''} 
                    onChange={handleInputChange} 
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-[#881798] uppercase tracking-wide">Customer Advance (₹) *</Label>
                  <Input 
                    name="advance_paid"
                    type="number" 
                    placeholder="0" 
                    className="h-9 text-sm border-[#881798] ring-1 ring-[#881798]/20 focus-visible:ring-[#881798] font-bold text-[#881798] bg-white" 
                    value={details?.advance_paid || ''} 
                    onChange={handleInputChange} 
                  />
                </div>
              </div>
            </div>

            {/* Packaging Selection for Custom Orders */}
            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5" /> Packaging Attached
                </h3>
                <Select onValueChange={onAddPackaging} value="">
                  <SelectTrigger className="h-7 w-[160px] text-[10px] bg-white font-semibold">
                    <SelectValue placeholder="Add Material..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(!availablePackaging || availablePackaging.length === 0) ? (
                      <SelectItem value="empty" disabled className="text-xs italic text-slate-400">No packaging available</SelectItem>
                    ) : (
                      availablePackaging.map(p => (
                        <SelectItem key={p.id} value={p.id} disabled={p.stock_count <= 0}>
                          {p.item_name} <span className="text-slate-400 ml-1">({p.stock_count})</span>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              {selectedPackaging && selectedPackaging.length > 0 && (
                <div className="flex flex-col gap-2 mt-2">
                  {selectedPackaging.map(sp => (
                    <div key={sp.id} className="flex items-center justify-between bg-white border border-slate-200 p-2 rounded-md shadow-sm">
                      <span className="text-xs font-semibold text-slate-700 pl-1">{sp.item_name}</span>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center border border-slate-200 rounded-sm bg-slate-50">
                          <button 
                            type="button"
                            onClick={() => onUpdatePackagingQty?.(sp.id, sp.quantity - 1)} 
                            className="px-2 py-1 text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-mono font-bold w-6 text-center">{sp.quantity}</span>
                          <button 
                            type="button"
                            onClick={() => onUpdatePackagingQty?.(sp.id, sp.quantity + 1)} 
                            disabled={sp.quantity >= sp.stock_count} 
                            className="px-2 py-1 text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button type="button" onClick={() => onRemovePackaging?.(sp.id)} className="text-slate-400 hover:text-red-500 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {/* TAB 2: PICKUP & FINAL BILLING */}
        {activeTab === 'pickup' && (
          <div className="space-y-4 animate-in fade-in duration-300 max-w-2xl mx-auto">
            <form onSubmit={handleSearchOrder} className="flex gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input 
                  placeholder="Enter Custom or E-Commerce Order # (e.g. ORD-9182)"
                  className="pl-9 h-10 border-slate-300 font-mono text-sm focus-visible:ring-[#881798]"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={isSearching} className="h-10 px-5 bg-[#881798] hover:bg-[#721080] text-white font-bold text-xs">
                {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Fetch Order'}
              </Button>
            </form>

            {searchError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <p className="text-xs font-medium">{searchError}</p>
              </div>
            )}

            {foundOrder && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 border-b border-slate-200 bg-white flex justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 font-mono">{foundOrder.order_number}</h3>
                      {foundOrder.source === 'ecommerce' && (
                        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[9px] py-0 flex items-center gap-1">
                          <Globe className="w-2.5 h-2.5" /> E-Commerce
                        </Badge>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium mt-0.5 uppercase tracking-widest">
                      {foundOrder.design_reference} • {foundOrder.item_category}
                    </p>
                    {foundOrder.customer_name && (
                      <p className="text-[10px] text-slate-600 mt-0.5">
                        {foundOrder.customer_name} {foundOrder.customer_phone ? `• ${foundOrder.customer_phone}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {foundOrder.inventory ? (
                      <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-[10px] py-0">Ready to Bill</Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-[10px] py-0">Needs Product Link</Badge>
                    )}
                    {Number(foundOrder.advance_paid || 0) > 0 && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Paid: ₹{Number(foundOrder.advance_paid).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  {!foundOrder.inventory ? (
                    <div className="space-y-4">
                      <div className="text-center py-4 border-b border-slate-200/60">
                        <Hammer className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-700">
                          {foundOrder.source === 'ecommerce'
                            ? 'No inventory item linked to this online order yet.'
                            : 'Item is still at the factory.'}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Scan an existing store tag below to link it and process the final GST invoice.
                        </p>
                      </div>

                      <div className="bg-purple-50/50 p-4 rounded-xl border border-purple-100">
                        <Label className="text-[11px] font-bold text-purple-900 uppercase tracking-widest flex items-center gap-1.5 mb-1.5">
                          <LinkIcon className="w-3.5 h-3.5" /> Fulfill from Store Stock
                        </Label>
                        <p className="text-[10px] text-purple-700/80 mb-3">Scan the product tag number to link it permanently to this order.</p>
                        <div className="flex gap-2">
                          <Input 
                            placeholder="Scan Tag No." 
                            className="h-10 text-xs bg-white focus-visible:ring-purple-500" 
                            value={linkBarcode}
                            onChange={e => setLinkBarcode(e.target.value)}
                          />
                          <Button 
                            onClick={handleLinkExistingItem} 
                            disabled={isLinking || !linkBarcode.trim()} 
                            className="h-10 px-4 text-xs bg-purple-600 hover:bg-purple-700 text-white font-bold shrink-0"
                          >
                            {isLinking ? <Loader2 className="w-4 h-4 animate-spin"/> : 'Link Item'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 p-2.5 rounded-lg border bg-white border-slate-200">
                        <Store className="h-4 w-4 text-slate-400" />
                        <div className="flex-1">
                          <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Current Location</p>
                          <p className="text-xs font-semibold text-slate-900">
                            {foundOrder.inventory.warehouse_id === currentLocationId ? 'In Store (Ready for Pickup)' : 'In Transit / At Different Branch'}
                          </p>
                        </div>
                        {foundOrder.inventory.warehouse_id === currentLocationId ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-500" />
                        )}
                      </div>

                      <Button 
                        disabled={foundOrder.inventory?.warehouse_id !== currentLocationId}
                        className="w-full h-10 bg-[#881798] hover:bg-[#721080] text-white font-bold text-xs shadow-sm mt-1"
                        onClick={() => {
                          if (onAddToBill) {
                            onAddToBill({
                              inventory_id: foundOrder.inventory.id,
                              barcode: foundOrder.inventory.barcode,
                              mrp: foundOrder.inventory.mrp,
                              advance_paid: foundOrder.advance_paid,
                              voucher_discount_locked: foundOrder.voucher_amount,
                              custom_order_id: foundOrder.source === 'custom' ? foundOrder.id : null,
                              ecommerce_order_id: foundOrder.ecommerce_order_id || null,
                              net_weight_g: foundOrder.inventory.net_weight_g,
                              gross_weight_g: foundOrder.inventory.gross_weight_g,
                              total_stone_weight_cts: foundOrder.inventory.total_stone_weight_cts,
                              item_category: foundOrder.inventory.item_category,
                              metal_type: foundOrder.inventory.metal_type,
                              purity_karat: foundOrder.inventory.purity_karat
                            })
                          }
                        }}
                      >
                        <IndianRupee className="h-3.5 w-3.5 mr-1.5" />
                        Process Final Invoice
                      </Button>

                      <Button 
                        disabled={isUnlinking}
                        variant="ghost" 
                        onClick={handleUnlinkItem} 
                        className="w-full h-8 text-[10px] text-slate-400 hover:text-red-600 mt-2"
                      >
                        {isUnlinking ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <X className="w-3 h-3 mr-1" />}
                        Wrong item linked? Unlink and try again
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  )
}