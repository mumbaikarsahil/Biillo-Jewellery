"use client"

import React, { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { useReactToPrint } from 'react-to-print'
import { JobBag } from '../types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { supabase } from '@/lib/supabaseClient'
import { useToast } from '@/components/ui/use-toast'
import { format } from 'date-fns'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import {
  Trash2, Plus, Save, ListPlus, AlertCircle, Hammer,
  Wrench, Check, ArrowLeft, Box, LayoutGrid, Loader2,
  Printer, CheckSquare, Square, History, Pencil
} from 'lucide-react'

import { ItemTagPreview } from '@/components/ItemTagPreview'

interface Props {
  job: JobBag & {
    karigars?: { full_name: string };
    created_at?: string;
    ledger_data?: any;
  }
}

type DraftItem = {
  id: string
  sku_reference: string
  ornament_type: string
  expected_gold_weight_g: string
  expected_diamond_weight_cts: string
  gold_karat: string
  diamond_pieces: string
  is_solitaire: boolean
  solitaire_pieces: string
  diamond_clarity: string
  diamond_shape: string
  diamond_color: string
  sieve_size: string
  custom_order_id?: string
  repair_ticket_id?: string
  store_restock_id?: string
  is_repair?: boolean
}

type LedgerMeta = {
  memoDate: string
  gstNo: string
  jurisdiction: string
  issuerName: string
  bannerText: string
}

const DEFAULT_LEDGER_META: LedgerMeta = {
  memoDate: format(new Date(), 'dd/MM/yyyy'),
  gstNo: '27AAOPM1004A1ZB',
  jurisdiction: 'Mumbai',
  issuerName: 'OSSAM JEWELS',
  bannerText: 'Please receive the following Diamonds and Metal on approval and for setting in jewellery or to show.'
}

const DIAMOND_SHAPES = ['Round', 'Princess', 'Oval', 'Marquise', 'Emerald', 'Pear', 'Cushion', 'Radiant', 'Heart', 'Asscher']
const DIAMOND_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'EF', 'FG', 'GH', 'HI', 'IJ', 'Fancy']
const DIAMOND_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VVS', 'VS1', 'VS2', 'VS', 'SI1', 'SI2', 'SI', 'I1', 'I2', 'I3']
const SIEVE_SIZES = ['-2', '+2-6', '+6-11', '+11-14', 'Stars', 'Melee', 'Pointers', 'Solitaires', 'Mixed']
const GOLD_KARATS = ['24K', '22K', '18K', '14K', 'PT950', '925 Sterling Silver']

const InputCell = ({
  value,
  onChange,
  className = ""
}: {
  value: string
  onChange: (val: string) => void
  className?: string
}) => (
  <input
    type="text"
    value={value || ''}
    onChange={e => onChange(e.target.value)}
    className={`w-full h-full min-h-[22px] bg-transparent border-none outline-none text-center text-blue-700 font-bold print:text-black focus:bg-blue-50/50 transition-colors ${className}`}
  />
)

interface LedgerTemplateProps {
  copyType: 'ORIGINAL' | 'DUPLICATE'
  job: Props['job']
  items: any[]
  ledgerEdits: Record<string, any>
  setLedgerEdits: React.Dispatch<React.SetStateAction<Record<string, any>>>
  emptyEdits: Record<number, any>
  setEmptyEdits: React.Dispatch<React.SetStateAction<Record<number, any>>>
  signatureEdits: { receiver: string; issuer: string }
  setSignatureEdits: React.Dispatch<React.SetStateAction<{ receiver: string; issuer: string }>>
  ledgerMeta: LedgerMeta
  setLedgerMeta: React.Dispatch<React.SetStateAction<LedgerMeta>>
}

function LedgerTemplate({
  copyType,
  job,
  items,
  ledgerEdits,
  setLedgerEdits,
  emptyEdits,
  setEmptyEdits,
  signatureEdits,
  setSignatureEdits,
  ledgerMeta,
  setLedgerMeta
}: LedgerTemplateProps) {
  return (
    <div className="w-full relative bg-white box-border p-4 print:p-2">
      <div className="absolute top-4 left-4 border-2 border-black px-1.5 py-0.5 text-[8px] font-black tracking-widest text-black z-10 bg-white shadow-sm print:shadow-none">
        {copyType}
      </div>

      <div className="text-center mb-1 shrink-0 mt-2">
        <input
          type="text"
          value={ledgerMeta.issuerName}
          onChange={(e) => setLedgerMeta(prev => ({ ...prev, issuerName: e.target.value }))}
          className="text-3xl font-black uppercase tracking-widest text-[#b91c1c] text-center w-full bg-transparent border-none outline-none focus:bg-blue-50/50 print:text-[#b91c1c] leading-none"
        />
        <p className="text-[12px] font-bold text-[#b91c1c] tracking-wide mt-1">Diamonds-n-Jewellery</p>
        <p className="text-[10px] font-bold text-[#b91c1c]">Issue to Karigar and Jewellery Receipt Mfg. Memo.</p>
      </div>

      <div className="flex justify-between items-end mb-2 shrink-0">
        <div className="flex flex-col gap-1">
          <div className="flex items-end gap-2 text-xs font-bold text-[#b91c1c]">
            <span className="w-16">MEMO No.:</span>
            <span className="border-b border-[#b91c1c] min-w-[150px] inline-block text-black px-2 pb-0.5">{job.job_bag_number}</span>
          </div>
          <div className="flex items-end gap-2 text-xs font-bold text-[#b91c1c]">
            <span className="w-16">Name :</span>
            <span className="border-b border-[#b91c1c] min-w-[250px] inline-block text-black px-2 pb-0.5">{job.karigars?.full_name || ''}</span>
          </div>
        </div>
        <div className="flex flex-col gap-1 items-end">
          <div className="flex items-end gap-2 text-xs font-bold text-[#b91c1c]">
            <span>Date :</span>
            <span className="border-b border-[#b91c1c] min-w-[120px] inline-block px-2 text-center pb-0.5">
              <input
                type="text"
                value={ledgerMeta.memoDate}
                onChange={e => setLedgerMeta(prev => ({ ...prev, memoDate: e.target.value }))}
                className="w-full text-center bg-transparent border-none outline-none text-black font-bold focus:bg-blue-50/50"
              />
            </span>
          </div>
          <div className="text-[10px] font-bold mt-1 text-[#b91c1c] flex items-center">
            GST NO:
            <input
              type="text"
              value={ledgerMeta.gstNo}
              onChange={e => setLedgerMeta(prev => ({ ...prev, gstNo: e.target.value }))}
              className="text-black ml-1 w-32 border-none outline-none focus:bg-blue-50/50 uppercase"
            />
          </div>
        </div>
      </div>

      <div className="w-full text-center border-y-2 border-[#b91c1c] py-0.5 mb-0 bg-red-50/10 shrink-0">
        <input
          type="text"
          value={ledgerMeta.bannerText}
          onChange={e => setLedgerMeta(prev => ({ ...prev, bannerText: e.target.value }))}
          className="w-full text-center text-[9px] font-bold text-[#b91c1c] bg-transparent border-none outline-none focus:bg-blue-50/50"
        />
      </div>

      <table className="w-full border-collapse border-2 border-t-0 border-[#b91c1c] text-[9px] text-center table-fixed">
        <colgroup>
          <col className="w-[4%]" />
          <col className="w-[5%]" />
          <col className="w-[12%]" />
          <col className="w-[8%]" />
          <col className="w-[6%]" />
          <col className="w-[7%]" />
          <col className="w-[6%]" />
          <col className="w-[6%]" />
          <col className="w-[6%]" />
          <col className="w-[9%]" />
          <col className="w-[15%]" />
          <col className="w-[7%]" />
          <col className="w-[6%]" />
          <col className="w-[6%]" />
        </colgroup>
        <thead className="print:break-inside-avoid">
          <tr className="text-[#b91c1c]">
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold" rowSpan={2}>Qty</th>
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold" rowSpan={2}>Sr.no</th>
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold" rowSpan={2}>Jewellery<br />Design</th>
            <th className="border-b border-r border-[#b91c1c] p-0 font-bold" colSpan={6}>Studding Details</th>
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold leading-tight" rowSpan={2}>Recieved<br />Date</th>
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold" colSpan={2}>Remark</th>
            <th className="border-b-2 border-r border-[#b91c1c] p-0 font-bold text-center" rowSpan={2}>Remark<br /><span className="font-normal text-[7px]">size</span></th>
            <th className="border-b-2 border-[#b91c1c] p-0 font-bold text-center" rowSpan={2}>Sign</th>
          </tr>
          <tr className="border-b-2 border-[#b91c1c] text-[#b91c1c]">
            <th className="border-r border-[#b91c1c] p-0.5 font-bold leading-tight">Dia<br />Specs</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold leading-tight">Pcs</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold leading-tight">Carats</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold leading-tight">G.KT</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold">14K</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold">18K</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-bold">Party</th>
            <th className="border-r border-[#b91c1c] p-0.5 font-normal">Place</th>
          </tr>
        </thead>
        <tbody className="text-black font-semibold">
          {items.map((item, idx) => {
            const editState = ledgerEdits[item.id] || {}
            const setEdit = (field: string, val: string) =>
              setLedgerEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], [field]: val } }))

            const karat = (editState.gKt || item.gold_karat || '').toUpperCase()
            const expGold = item.expected_gold_weight_g || ''

            return (
              <tr key={item.id} className="border-b border-[#b91c1c] h-[26px]">
                <td className="border-r border-[#b91c1c] p-0.5">1</td>
                <td className="border-r border-[#b91c1c] p-0.5">{idx + 1}</td>
                <td className="border-r border-[#b91c1c] p-0.5 text-[8px] leading-tight break-words">{item.sku_reference}</td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[7.5px]" value={editState.typeOfDia} onChange={(v) => setEdit('typeOfDia', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.diaPcs} onChange={(v) => setEdit('diaPcs', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0.5">{item.expected_diamond_weight_cts || ''}</td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.gKt} onChange={(v) => setEdit('gKt', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0.5">{karat.includes('14') ? expGold : ''}</td>
                <td className="border-r border-[#b91c1c] p-0.5">{karat.includes('18') ? expGold : ''}</td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.receivedDate} onChange={(v) => setEdit('receivedDate', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px] text-left px-1" value={editState.partyName} onChange={(v) => setEdit('partyName', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.partyPlace} onChange={(v) => setEdit('partyPlace', v)} />
                </td>
                <td className="border-r border-[#b91c1c] p-0">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.remarkSize} onChange={(v) => setEdit('remarkSize', v)} />
                </td>
                <td className="p-0 border-l border-[#b91c1c]">
                  <InputCell className="min-h-[26px] text-[8px]" value={editState.signature} onChange={(v) => setEdit('signature', v)} />
                </td>
              </tr>
            )
          })}

          {Array.from({ length: items.length === 0 ? 3 : 0 }).map((_, idx) => {
            const editState = emptyEdits[idx] || {}
            const setEdit = (field: string, val: string) =>
              setEmptyEdits(prev => ({ ...prev, [idx]: { ...prev[idx], [field]: val } }))
            return (
              <tr key={`empty-${idx}`} className="border-b border-[#b91c1c] h-[26px]">
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.typeOfDia} onChange={(v) => setEdit('typeOfDia', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.diaPcs} onChange={(v) => setEdit('diaPcs', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.gKt} onChange={(v) => setEdit('gKt', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0.5"></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.receivedDate} onChange={(v) => setEdit('receivedDate', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px] text-left px-1" value={editState.partyName} onChange={(v) => setEdit('partyName', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.partyPlace} onChange={(v) => setEdit('partyPlace', v)} /></td>
                <td className="border-r border-[#b91c1c] p-0"><InputCell className="min-h-[26px]" value={editState.remarkSize} onChange={(v) => setEdit('remarkSize', v)} /></td>
                <td className="p-0 border-l border-[#b91c1c]"><InputCell className="min-h-[26px]" value={editState.signature} onChange={(v) => setEdit('signature', v)} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="w-full border-2 border-t-0 border-[#b91c1c] flex flex-col text-[#b91c1c] print:break-inside-avoid" style={{ pageBreakInside: 'avoid' }}>
        <div className="flex border-b-2 border-[#b91c1c] bg-red-50/10">
          <div className="flex-1 py-1 px-2 text-center text-[9px] font-bold border-r-2 border-[#b91c1c] leading-tight">
            Acknowledgement of entrustment as per the conditions on reverse
          </div>
          <div className="flex-1 py-1 px-2 text-center text-[9px] font-bold flex items-center justify-center">
            Subject to
            <input
              type="text"
              value={ledgerMeta.jurisdiction}
              onChange={e => setLedgerMeta(prev => ({ ...prev, jurisdiction: e.target.value }))}
              className="w-16 mx-1 text-center bg-transparent border-none outline-none focus:bg-blue-50/50"
            />
            Jurisdiction
          </div>
        </div>
        <div className="flex h-12">
          <div className="flex-1 p-1 text-center text-[9px] font-bold border-r-2 border-[#b91c1c] flex flex-col justify-end items-center">
            <input
              type="text"
              className="w-[80%] min-h-[20px] border-none bg-transparent outline-none text-blue-700 font-bold text-center print:text-black focus:bg-blue-50/50 mb-0.5"
              value={signatureEdits.receiver}
              onChange={e => setSignatureEdits(prev => ({ ...prev, receiver: e.target.value }))}
            />
            Receiver&apos;s Signature
          </div>
          <div className="flex-1 p-1 text-center text-[9px] font-bold flex flex-col justify-end items-center">
            <input
              type="text"
              className="w-[80%] min-h-[20px] border-none bg-transparent outline-none text-blue-700 font-bold text-center print:text-black focus:bg-blue-50/50 mb-0.5"
              value={signatureEdits.issuer}
              onChange={e => setSignatureEdits(prev => ({ ...prev, issuer: e.target.value }))}
            />
            For {ledgerMeta.issuerName}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function OverviewTab({ job }: Props) {
  const [items, setItems] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { toast } = useToast()

  const searchParams = useSearchParams()
  const customOrderId = searchParams.get('custom_order')
  const repairTicketId = searchParams.get('repair_ticket')
  const storeRestockId = searchParams.get('store_restock')

  const [activeCustomOrderId, setActiveCustomOrderId] = useState<string | null>(null)
  const [activeRepairTicketId, setActiveRepairTicketId] = useState<string | null>(null)
  const [activeStoreRestockId, setActiveStoreRestockId] = useState<string | null>(null)

  const [draftItems, setDraftItems] = useState<DraftItem[]>([])
  const [isSaving, setIsSaving] = useState(false)

  // Edit Pending Item Modal state
  const [editingItem, setEditingItem] = useState<any | null>(null)
  const [isUpdatingItem, setIsUpdatingItem] = useState(false)
  const [editForm, setEditForm] = useState({
    sku_reference: '',
    ornament_type: '',
    expected_gold_weight_g: '',
    expected_diamond_weight_cts: '',
    gold_karat: '14K',
    diamond_pieces: '',
    is_solitaire: false,
    solitaire_pieces: '',
    diamond_shape: '',
    diamond_color: '',
    diamond_clarity: '',
    sieve_size: '',
  })

  const [quantity, setQuantity] = useState('1')
  const [skuReference, setSkuReference] = useState('')
  const [ornamentType, setOrnamentType] = useState('')
  const [expectedGold, setExpectedGold] = useState('')
  const [expectedDiamond, setExpectedDiamond] = useState('')

  const [goldKarat, setGoldKarat] = useState('14K')
  const [diamondPieces, setDiamondPieces] = useState('')
  const [isSolitaire, setIsSolitaire] = useState(false)
  const [solitairePieces, setSolitairePieces] = useState('')
  const [diamondClarity, setDiamondClarity] = useState('')
  const [diamondShape, setDiamondShape] = useState('')
  const [diamondColor, setDiamondColor] = useState('')
  const [sieveSize, setSieveSize] = useState('')

  const [categories, setCategories] = useState<string[]>([
    'BANGLE', 'BRACELET', 'GENTS RING', 'GENTS STUD',
    'LADIES RING', 'NECKLACE SET', 'NOSEPIN',
    'PENDANT', 'TANMANIA', 'TOPS'
  ])
  const [showCustomType, setShowCustomType] = useState(false)
  const [skuSuggestions, setSkuSuggestions] = useState<string[]>([])
  const [showSkuSuggestions, setShowSkuSuggestions] = useState(false)

  const [selectedPrintIds, setSelectedPrintIds] = useState<Set<string>>(new Set())
  const printRef = useRef<HTMLDivElement>(null)
  const documentPrintRef = useRef<HTMLDivElement>(null)

  const [showLedgerPaper, setShowLedgerPaper] = useState(false)
  const [isSavingLedger, setIsSavingLedger] = useState(false)
  const [versions, setVersions] = useState<any[]>([])
  const [activeVersion, setActiveVersion] = useState<string>("")
  const [printLayout, setPrintLayout] = useState<'2_ON_1' | '1_PER_PAGE'>('2_ON_1')
  const MAX_ITEMS_FOR_2_ON_1 = 7

  useEffect(() => {
    setPrintLayout(items.length > MAX_ITEMS_FOR_2_ON_1 ? '1_PER_PAGE' : '2_ON_1')
  }, [items.length])

  const [ledgerEdits, setLedgerEdits] = useState<Record<string, any>>({})
  const [emptyEdits, setEmptyEdits] = useState<Record<number, any>>({})
  const [signatureEdits, setSignatureEdits] = useState({ receiver: '', issuer: '' })
  const [ledgerMeta, setLedgerMeta] = useState<LedgerMeta>(DEFAULT_LEDGER_META)

  useEffect(() => {
    if (job.ledger_data) {
      const current = job.ledger_data.current || job.ledger_data
      if (current && Object.keys(current).length > 0) {
        setLedgerEdits(current.ledgerEdits || {})
        setEmptyEdits(current.emptyEdits || {})
        setSignatureEdits(current.signatureEdits || { receiver: '', issuer: '' })
        setLedgerMeta(current.ledgerMeta || DEFAULT_LEDGER_META)
      }

      const history = job.ledger_data.history || []
      setVersions(history)
      if (history.length > 0) setActiveVersion(history[0].timestamp)
    }
  }, [job.ledger_data])

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `JobBag-Tags-${job.job_bag_number}`,
  })

  const handlePrintDocument = useReactToPrint({
    contentRef: documentPrintRef,
    documentTitle: `JobBag-Ledger-${job.job_bag_number}`,
  })

  useEffect(() => {
    fetchItems()
    fetchExistingCategories()
  }, [job.id])

  const fetchExistingCategories = async () => {
    const { data } = await supabase.from('job_bag_items').select('ornament_type').neq('ornament_type', null).limit(300)
    if (data) {
      const uniqueCategories = Array.from(new Set(data.map(d => d.ornament_type))).filter(Boolean) as string[]
      setCategories(prev => Array.from(new Set([...prev, ...uniqueCategories])).sort())
    }
  }

  const handleSkuSearch = async (val: string) => {
    setSkuReference(val)
    if (val.length < 2) { setSkuSuggestions([]); return }
    const { data } = await supabase.from('job_bag_items').select('sku_reference').ilike('sku_reference', `%${val}%`).limit(10)
    if (data) setSkuSuggestions(Array.from(new Set(data.map(d => d.sku_reference))) as string[])
  }

  useEffect(() => {
    if (customOrderId) {
      const fetchCustomOrderDetails = async () => {
        const { data, error } = await supabase.from('custom_orders').select('*').eq('id', customOrderId).single()
        if (!error && data) {
          setSkuReference(data.design_reference || '')
          setOrnamentType(data.item_category || '')
          setExpectedGold(data.expected_gold_g?.toString() || '')
          setExpectedDiamond(data.expected_diamond_cts?.toString() || '')
          setActiveCustomOrderId(data.id)
          if (data.item_category && !categories.includes(data.item_category)) setCategories(prev => [...prev, data.item_category])
          toast({ title: "Store Request Loaded", description: "Custom order specifications have been populated in the grid." })
        }
      }
      fetchCustomOrderDetails()
    }
  }, [customOrderId])

  useEffect(() => {
    if (repairTicketId) {
      const fetchRepairDetails = async () => {
        const { data, error } = await supabase.from('repair_tickets').select('*').eq('id', repairTicketId).single()
        if (!error && data) {
          setSkuReference(data.ticket_number || '')
          setOrnamentType(data.item_description || 'Repair')
          setExpectedGold(data.gross_weight_g?.toString() || '')
          setActiveRepairTicketId(data.id)
          if (!categories.includes('Repair')) setCategories(prev => [...prev, 'Repair'])
          toast({ title: "Repair Ticket Loaded", description: "Repair specifications have been populated in the grid." })
        }
      }
      fetchRepairDetails()
    }
  }, [repairTicketId])

  useEffect(() => {
    if (storeRestockId) {
      const fetchRestockDetails = async () => {
        const { data, error } = await supabase.from('branch_restock_requests').select('*').eq('id', storeRestockId).single()
        if (!error && data) {
          setSkuReference(data.sku_reference || data.design_reference || '')
          setOrnamentType(data.item_category || data.category || 'Restock')
          setExpectedGold(data.expected_gold_g?.toString() || '')
          setExpectedDiamond(data.expected_diamond_cts?.toString() || '')
          setActiveStoreRestockId(data.id)
          const cat = data.item_category || data.category
          if (cat && !categories.includes(cat)) setCategories(prev => [...prev, cat])
          toast({ title: "Store Restock Loaded", description: "Restock specifications have been populated in the grid." })
        }
      }
      fetchRestockDetails()
    }
  }, [storeRestockId])

  const fetchItems = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase.from('job_bag_items').select('*, inventory_items(*)').eq('job_bag_id', job.id).order('created_at', { ascending: true })
      if (error) throw error
      setItems(data || [])
    } catch (error: any) {
      toast({ title: "Error fetching items", description: error.message, variant: "destructive" })
    } finally {
      setIsLoading(false)
    }
  }

  const openEditPendingItem = (item: any) => {
    setEditingItem(item)
    setEditForm({
      sku_reference: item.sku_reference || '',
      ornament_type: item.ornament_type || '',
      expected_gold_weight_g: item.expected_gold_weight_g?.toString() || '',
      expected_diamond_weight_cts: item.expected_diamond_weight_cts?.toString() || '',
      gold_karat: item.gold_karat || '14K',
      diamond_pieces: item.diamond_pieces?.toString() || '',
      is_solitaire: Boolean(item.is_solitaire),
      solitaire_pieces: item.solitaire_pieces?.toString() || '',
      diamond_shape: item.diamond_shape || '',
      diamond_color: item.diamond_color || '',
      diamond_clarity: item.diamond_clarity || '',
      sieve_size: item.sieve_size || '',
    })
  }

  const saveEditedItem = async () => {
    if (!editingItem) return
    if (!editForm.sku_reference.trim()) {
      return toast({ title: 'Missing Data', description: 'SKU reference is required.', variant: 'destructive' })
    }
    setIsUpdatingItem(true)
    try {
      const { error } = await supabase
        .from('job_bag_items')
        .update({
          sku_reference: editForm.sku_reference.trim().toUpperCase(),
          ornament_type: editForm.ornament_type || null,
          expected_gold_weight_g: editForm.expected_gold_weight_g ? parseFloat(editForm.expected_gold_weight_g) : null,
          expected_diamond_weight_cts: editForm.expected_diamond_weight_cts ? parseFloat(editForm.expected_diamond_weight_cts) : null,
          gold_karat: editForm.gold_karat || null,
          diamond_pieces: editForm.diamond_pieces ? parseInt(editForm.diamond_pieces, 10) : null,
          is_solitaire: editForm.is_solitaire,
          solitaire_pieces: editForm.is_solitaire && editForm.solitaire_pieces ? parseInt(editForm.solitaire_pieces, 10) : null,
          diamond_shape: editForm.diamond_shape || null,
          diamond_color: editForm.diamond_color || null,
          diamond_clarity: editForm.diamond_clarity || null,
          sieve_size: editForm.sieve_size || null,
        })
        .eq('id', editingItem.id)
        .eq('status', 'pending')

      if (error) throw error
      toast({ title: 'Updated', description: 'Pending item specifications updated.' })
      setEditingItem(null)
      fetchItems()
    } catch (error: any) {
      toast({ title: 'Update Failed', description: error.message, variant: 'destructive' })
    } finally {
      setIsUpdatingItem(false)
    }
  }

  const handleAddDrafts = (e: React.FormEvent) => {
    e.preventDefault()
    if (!skuReference) return toast({ title: "Missing Data", description: "SKU/Style reference is required.", variant: "destructive" })

    const qty = parseInt(quantity) || 1
    const newDrafts: DraftItem[] = []

    for (let i = 0; i < qty; i++) {
      const suffix = qty > 1 ? `-${(i + 1).toString().padStart(2, '0')}` : ''
      newDrafts.push({
        id: Math.random().toString(36).substring(7),
        sku_reference: `${skuReference}${suffix}`,
        ornament_type: ornamentType,
        expected_gold_weight_g: expectedGold,
        expected_diamond_weight_cts: expectedDiamond,
        gold_karat: goldKarat,
        diamond_pieces: diamondPieces,
        is_solitaire: isSolitaire,
        solitaire_pieces: isSolitaire ? solitairePieces : '',
        diamond_clarity: diamondClarity,
        diamond_shape: diamondShape,
        diamond_color: diamondColor,
        sieve_size: sieveSize,
        custom_order_id: activeCustomOrderId || undefined,
        repair_ticket_id: activeRepairTicketId || undefined,
        store_restock_id: activeStoreRestockId || undefined,
        is_repair: !!activeRepairTicketId
      })
    }

    setDraftItems([...draftItems, ...newDrafts])
    setActiveCustomOrderId(null); setActiveRepairTicketId(null); setActiveStoreRestockId(null)
    setSkuReference(''); setQuantity('1'); setDiamondPieces(''); setSolitairePieces('')
  }

  const updateDraftItem = (id: string, field: keyof DraftItem, value: string | boolean) => {
    setDraftItems(drafts => drafts.map(draft => draft.id === id ? { ...draft, [field]: value } : draft))
  }

  const removeDraftItem = (id: string) => setDraftItems(drafts => drafts.filter(draft => draft.id !== id))

  const saveDraftsToDatabase = async () => {
    if (draftItems.length === 0) return
    setIsSaving(true)
    try {
      const payload = draftItems.map(draft => ({
        job_bag_id: job.id,
        sku_reference: draft.sku_reference,
        ornament_type: draft.ornament_type || null,
        expected_gold_weight_g: draft.expected_gold_weight_g ? parseFloat(draft.expected_gold_weight_g) : null,
        expected_diamond_weight_cts: draft.expected_diamond_weight_cts ? parseFloat(draft.expected_diamond_weight_cts) : null,
        gold_karat: draft.gold_karat || null,
        diamond_pieces: draft.diamond_pieces ? parseInt(draft.diamond_pieces, 10) : null,
        is_solitaire: draft.is_solitaire,
        solitaire_pieces: draft.is_solitaire && draft.solitaire_pieces ? parseInt(draft.solitaire_pieces, 10) : null,
        diamond_clarity: draft.diamond_clarity || null,
        diamond_shape: draft.diamond_shape || null,
        diamond_color: draft.diamond_color || null,
        sieve_size: draft.sieve_size || null,
        custom_order_id: draft.custom_order_id || null,
        repair_ticket_id: draft.repair_ticket_id || null,
        store_restock_id: draft.store_restock_id || null,
        is_repair: draft.is_repair || false,
        status: 'pending'
      }))

      const { error } = await supabase.from('job_bag_items').insert(payload)
      if (error) throw error

      const linkedOrderIds = draftItems.filter(d => d.custom_order_id).map(d => d.custom_order_id)
      if (linkedOrderIds.length > 0) await supabase.from('custom_orders').update({ status: 'in_production' }).in('id', linkedOrderIds)

      const linkedRepairIds = draftItems.filter(d => d.repair_ticket_id).map(d => d.repair_ticket_id)
      if (linkedRepairIds.length > 0) await supabase.from('repair_tickets').update({ status: 'in_repair' }).in('id', linkedRepairIds)

      const linkedRestockIds = draftItems.filter(d => d.store_restock_id).map(d => d.store_restock_id)
      if (linkedRestockIds.length > 0) await supabase.from('branch_restock_requests').update({ status: 'in_production' }).in('id', linkedRestockIds)

      toast({ title: "Success", description: `Added ${draftItems.length} items to job bag.` })
      setDraftItems([]); fetchItems(); fetchExistingCategories()
      window.history.replaceState(null, '', window.location.pathname)
    } catch (error: any) {
      toast({ title: "Database Error", description: error.message, variant: "destructive" })
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveLedgerToDatabase = async () => {
    setIsSavingLedger(true)
    try {
      const currentPayload = { ledgerEdits, emptyEdits, signatureEdits, ledgerMeta }
      const timestampStr = new Date().toISOString()
      const newVersion = { timestamp: timestampStr, data: currentPayload }
      const updatedHistory = [newVersion, ...versions].slice(0, 10)

      const { error } = await supabase.from('job_bags').update({
        ledger_data: { current: currentPayload, history: updatedHistory }
      }).eq('id', job.id)
      if (error) throw error

      toast({ title: "Ledger Saved", description: "Ledger state and version safely backed up." })
      setVersions(updatedHistory)
      setActiveVersion(timestampStr)
    } catch (error: any) {
      toast({ title: "Database Error", description: error.message, variant: "destructive" })
    } finally {
      setIsSavingLedger(false)
    }
  }

  const loadVersion = (timestamp: string) => {
    setActiveVersion(timestamp)
    const v = versions.find(v => v.timestamp === timestamp)
    if (v && v.data) {
      setLedgerEdits(v.data.ledgerEdits || {})
      setEmptyEdits(v.data.emptyEdits || {})
      setSignatureEdits(v.data.signatureEdits || { receiver: '', issuer: '' })
      setLedgerMeta(v.data.ledgerMeta || DEFAULT_LEDGER_META)
      toast({ title: "Version Restored", description: `Loaded ledger from ${format(new Date(timestamp), 'dd/MM/yyyy HH:mm')}` })
    }
  }

  const openPrintLedger = () => {
    const merged: Record<string, any> = { ...ledgerEdits }
    items.forEach(item => {
      const tags = [
        item.custom_order_id && 'Custom',
        item.is_repair && 'Repair',
        item.store_restock_id && 'Restock'
      ].filter(Boolean).join(', ')

      const diaPcsLabel = item.is_solitaire
        ? `${item.solitaire_pieces || ''}S/${item.diamond_pieces || ''}`
        : (item.diamond_pieces ? String(item.diamond_pieces) : '')

      const diaSpecsLabel = [item.diamond_shape, item.diamond_color, item.diamond_clarity]
        .filter(Boolean)
        .join('/')

      const existing = merged[item.id] || {}
      merged[item.id] = {
        typeOfDia: existing.typeOfDia ?? diaSpecsLabel,
        diaPcs: existing.diaPcs ?? diaPcsLabel,
        gKt: existing.gKt ?? (item.gold_karat || ''),
        receivedDate: existing.receivedDate ?? (item.status === 'received' ? format(new Date(), 'dd/MM/yyyy') : ''),
        partyName: existing.partyName ?? tags,
        partyPlace: existing.partyPlace ?? '',
        remarkSize: existing.remarkSize ?? (item.sieve_size || ''),
        signature: existing.signature ?? '',
      }
    })
    setLedgerEdits(merged)
    setShowLedgerPaper(true)
  }

  const deleteSavedItem = async (itemId: string, status: string) => {
    if (status !== 'pending') return toast({ title: "Cannot Delete", description: "Only pending items can be deleted.", variant: "destructive" })
    if (!confirm("Are you sure you want to remove this item from the job bag?")) return
    try {
      const { error } = await supabase.from('job_bag_items').delete().eq('id', itemId)
      if (error) throw error
      toast({ title: "Removed", description: "Item successfully removed." })
      fetchItems()
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    }
  }

  const receivedItems = items.filter(i => i.status === 'received')
  const isAllReceivedSelected = receivedItems.length > 0 && receivedItems.every(i => selectedPrintIds.has(i.id))

  const togglePrintSelectAll = () => {
    if (isAllReceivedSelected) setSelectedPrintIds(new Set())
    else setSelectedPrintIds(new Set(receivedItems.map(i => i.id)))
  }

  const togglePrintSelect = (id: string) => {
    const newSet = new Set(selectedPrintIds)
    if (newSet.has(id)) newSet.delete(id)
    else newSet.add(id)
    setSelectedPrintIds(newSet)
  }

  const itemsToPrint = items.filter(i => selectedPrintIds.has(i.id)).map(i => i.inventory_items?.[0]).filter(Boolean)
  const isCustomLoaded = !!activeCustomOrderId; const isRepairLoaded = !!activeRepairTicketId; const isRestockLoaded = !!activeStoreRestockId
  const cardBorderClass = isCustomLoaded ? 'border-purple-200' : isRepairLoaded ? 'border-amber-200' : isRestockLoaded ? 'border-blue-200' : 'border-gray-200/60'
  const buttonClass = isCustomLoaded ? 'bg-purple-600 hover:bg-purple-700 text-white' : isRepairLoaded ? 'bg-amber-600 hover:bg-amber-700 text-white' : isRestockLoaded ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-gray-900 hover:bg-gray-800 text-white'

  return (
    <>
      <div className="space-y-6">
        <Card className="shadow-sm border-gray-200/60 rounded-2xl overflow-hidden bg-white">
          <CardContent className="p-5 sm:p-6">
            <div className="flex justify-between items-center mb-5 border-b border-gray-100 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 mb-1">Job Bag Reference</p>
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">{job.job_bag_number}</h2>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  onClick={openPrintLedger}
                  variant="outline"
                  size="sm"
                  className="h-8 px-4 text-xs font-bold uppercase shadow-sm bg-white hover:bg-gray-50 text-gray-700 transition-colors hidden sm:flex border-gray-300"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" /> Print Ledger
                </Button>
                <Badge variant="secondary" className="bg-gray-100 text-gray-600 uppercase tracking-widest text-[10px] font-bold px-2.5 py-1 rounded-lg">
                  {job.status}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Category</p>
                <p className="text-sm font-semibold text-gray-800">{job.product_category || 'Unspecified'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Design Code</p>
                <p className="text-sm font-semibold text-gray-800">{job.design_code || 'N/A'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Est. Metal</p>
                <p className="text-sm font-semibold text-gray-800">{job.gold_expected_weight_g || 0} <span className="text-gray-400 font-medium">g</span></p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Est. Diamond</p>
                <p className="text-sm font-semibold text-gray-800">{job.diamond_expected_weight_cts || 0} <span className="text-gray-400 font-medium">cts</span></p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* FAST SKU ENTRY CARD */}
        <Card className={`shadow-sm overflow-visible rounded-2xl bg-white transition-colors border ${cardBorderClass}`}>
          <CardHeader className="py-4 px-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
            <CardTitle className="text-[13px] font-bold text-gray-700 flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-gray-400" strokeWidth={2} />
              Fast SKU Entry Grid
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              {isCustomLoaded && (
                <Badge variant="secondary" className="bg-purple-50 text-purple-700 border-purple-200/50 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-lg flex items-center gap-1.5">
                  <Hammer className="w-3 h-3" strokeWidth={2} /> Custom Order Linked
                </Badge>
              )}
              {isRepairLoaded && (
                <Badge variant="secondary" className="bg-amber-50 text-amber-700 border-amber-200/50 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-lg flex items-center gap-1.5">
                  <Wrench className="w-3 h-3" strokeWidth={2} /> Repair Ticket Linked
                </Badge>
              )}
              {isRestockLoaded && (
                <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-200/50 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-lg flex items-center gap-1.5">
                  <Box className="w-3 h-3" strokeWidth={2} /> Restock Linked
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-visible">

            <form onSubmit={handleAddDrafts} className="flex flex-col md:flex-row md:flex-wrap md:items-end gap-3 p-5 border-b border-gray-100 overflow-visible">

              <div className="w-full md:w-20 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Qty</Label>
                <Input type="number" min="1" required className="h-10 rounded-xl text-sm font-semibold bg-gray-50 border-gray-200/60" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>

              <div className="w-full md:flex-1 min-w-[140px] space-y-1.5 relative">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Base SKU / Style <span className="text-red-400">*</span></Label>
                <Input
                  required
                  placeholder="e.g. RNG-101"
                  className="h-10 rounded-xl text-sm font-semibold bg-gray-50 border-gray-200/60 font-mono uppercase"
                  value={skuReference}
                  onChange={(e) => handleSkuSearch(e.target.value)}
                  onFocus={() => setShowSkuSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSkuSuggestions(false), 200)}
                />
                {showSkuSuggestions && skuSuggestions.length > 0 && (
                  <div className="absolute top-full left-0 w-full mt-2 bg-white border border-gray-200 shadow-xl rounded-xl z-50 max-h-48 overflow-y-auto p-1">
                    {skuSuggestions.map(sku => (
                      <div
                        key={sku}
                        className="px-3 py-2.5 text-sm font-medium hover:bg-gray-50 hover:text-blue-600 cursor-pointer rounded-lg"
                        onClick={() => { setSkuReference(sku); setSkuSuggestions([]); setShowSkuSuggestions(false) }}
                      >
                        {sku}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="w-full md:flex-1 min-w-[140px] space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Category Type</Label>
                {!showCustomType ? (
                  <Select value={ornamentType} onValueChange={(val) => {
                    if (val === 'NEW') { setShowCustomType(true); setOrnamentType('') }
                    else { setOrnamentType(val) }
                  }}>
                    <SelectTrigger className="h-10 rounded-xl text-sm font-medium bg-gray-50 border-gray-200/60">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-xl border-gray-100 p-1">
                      {categories.map(c => <SelectItem key={c} value={c} className="text-sm font-medium rounded-lg py-2">{c}</SelectItem>)}
                      <SelectItem value="NEW" className="text-sm font-bold text-blue-600 rounded-lg py-2">+ Add Custom Type</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex gap-1.5 h-10">
                    <Input placeholder="Custom Type" className="h-10 rounded-xl text-sm bg-white border-blue-300" value={ornamentType} onChange={(e) => setOrnamentType(e.target.value)} />
                    <Button type="button" className="h-10 w-10 shrink-0 bg-blue-600 text-white rounded-xl" size="icon" onClick={() => { setShowCustomType(false); if (ornamentType && !categories.includes(ornamentType)) setCategories(prev => [...prev, ornamentType].sort()) }}>
                      <Check className="h-4 w-4" strokeWidth={2.5} />
                    </Button>
                    <Button type="button" variant="ghost" className="h-10 w-10 shrink-0 rounded-xl" size="icon" onClick={() => { setShowCustomType(false); setOrnamentType('') }}>
                      <ArrowLeft className="h-4 w-4" strokeWidth={2} />
                    </Button>
                  </div>
                )}
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Exp. Metal (g)</Label>
                <div className="relative">
                  <Input type="number" step="0.001" placeholder="0.00" className="h-10 rounded-xl text-sm font-semibold bg-gray-50 border-gray-200/60 pr-6" value={expectedGold} onChange={(e) => setExpectedGold(e.target.value)} />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400">g</span>
                </div>
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Exp. Dia</Label>
                <div className="relative">
                  <Input type="number" step="0.01" placeholder="0.00" className="h-10 rounded-xl text-sm font-semibold bg-gray-50 border-gray-200/60 pr-6" value={expectedDiamond} onChange={(e) => setExpectedDiamond(e.target.value)} />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400">ct</span>
                </div>
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Gold Karat</Label>
                <Select value={goldKarat} onValueChange={setGoldKarat}>
                  <SelectTrigger className="h-10 rounded-xl text-xs font-semibold bg-gray-50 border-gray-200/60"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GOLD_KARATS.map(k => (
                      <SelectItem key={k} value={k} className="text-xs">{k === '925 Sterling Silver' ? '925 Silver' : k}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="w-full md:w-24 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Dia Pcs</Label>
                <Input type="number" min="0" placeholder="0" className="h-10 rounded-xl text-sm font-semibold bg-gray-50 border-gray-200/60" value={diamondPieces} onChange={(e) => setDiamondPieces(e.target.value)} />
              </div>

              <div className="w-full md:w-36 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Solitaire</Label>
                <div className="flex items-center gap-2 h-10 px-2.5 rounded-xl bg-gray-50 border border-gray-200/60">
                  <input
                    type="checkbox"
                    checked={isSolitaire}
                    onChange={(e) => { const checked = e.target.checked; setIsSolitaire(checked); if (!checked) setSolitairePieces('') }}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span className="text-xs font-medium text-gray-700">Yes</span>
                  {isSolitaire && (
                    <Input type="number" min="1" placeholder="Pcs" className="h-7 w-14 text-xs bg-white px-1.5" value={solitairePieces} onChange={(e) => setSolitairePieces(e.target.value)} />
                  )}
                </div>
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Shape</Label>
                <Select value={diamondShape} onValueChange={setDiamondShape}>
                  <SelectTrigger className="h-10 rounded-xl text-xs bg-gray-50 border-gray-200/60"><SelectValue placeholder="Shape" /></SelectTrigger>
                  <SelectContent>
                    {DIAMOND_SHAPES.map(s => (
                      <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="w-full md:w-24 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Color</Label>
                <Select value={diamondColor} onValueChange={setDiamondColor}>
                  <SelectTrigger className="h-10 rounded-xl text-xs bg-gray-50 border-gray-200/60"><SelectValue placeholder="Color" /></SelectTrigger>
                  <SelectContent>
                    {DIAMOND_COLORS.map(c => (
                      <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Clarity</Label>
                <Select value={diamondClarity} onValueChange={setDiamondClarity}>
                  <SelectTrigger className="h-10 rounded-xl text-xs bg-gray-50 border-gray-200/60"><SelectValue placeholder="Clarity" /></SelectTrigger>
                  <SelectContent>
                    {DIAMOND_CLARITIES.map(c => (
                      <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="w-full md:w-28 space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-widest text-gray-500">Sieve</Label>
                <Select value={sieveSize} onValueChange={setSieveSize}>
                  <SelectTrigger className="h-10 rounded-xl text-xs bg-gray-50 border-gray-200/60"><SelectValue placeholder="Sieve" /></SelectTrigger>
                  <SelectContent>
                    {SIEVE_SIZES.map(s => (
                      <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button type="submit" className={`w-full md:w-auto h-10 px-5 rounded-xl text-[13px] font-bold shadow-sm transition-all active:scale-95 ${buttonClass}`}>
                <Plus className="w-4 h-4 mr-1.5" strokeWidth={2} /> Stage
              </Button>
            </form>

            {draftItems.length > 0 && (
              <div className="p-0 animate-in fade-in duration-300">
                <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
                  <Table>
                    <TableHeader className="bg-gray-50/50 sticky top-0 z-10 backdrop-blur-md">
                      <TableRow className="border-gray-200/60 hover:bg-transparent">
                        <TableHead className="w-[50px]"></TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">SKU / Style Ref</TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">Category</TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">Specs</TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">Exp. Metal (g)</TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">Exp. Dia (ct)</TableHead>
                        <TableHead className="text-[10px] font-bold uppercase tracking-widest text-gray-500 h-10">Context Tags</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {draftItems.map((draft) => (
                        <TableRow key={draft.id} className={draft.is_repair ? "bg-amber-50/30" : draft.custom_order_id ? "bg-purple-50/30" : draft.store_restock_id ? "bg-blue-50/30" : "bg-white hover:bg-gray-50/50 border-gray-100"}>
                          <TableCell className="p-2 text-center">
                            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50" onClick={() => removeDraftItem(draft.id)}>
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </Button>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-9 rounded-lg text-xs font-bold bg-white border-gray-200" value={draft.sku_reference} onChange={(e) => updateDraftItem(draft.id, 'sku_reference', e.target.value)} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input className="h-9 rounded-lg text-xs font-medium bg-white border-gray-200" value={draft.ornament_type} onChange={(e) => updateDraftItem(draft.id, 'ornament_type', e.target.value)} />
                          </TableCell>
                          <TableCell className="p-2 text-xs text-gray-700">
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="outline" className="text-[10px]">{draft.gold_karat}</Badge>
                              {draft.diamond_pieces && <Badge variant="outline" className="text-[10px]">{draft.diamond_pieces} pcs</Badge>}
                              {draft.is_solitaire && (
                                <Badge variant="secondary" className="text-[10px] bg-blue-50 text-blue-700">
                                  Solitaire: {draft.solitaire_pieces || '?'}
                                </Badge>
                              )}
                              {draft.diamond_shape && <Badge variant="outline" className="text-[10px]">{draft.diamond_shape}</Badge>}
                              {draft.diamond_color && <Badge variant="outline" className="text-[10px]">{draft.diamond_color}</Badge>}
                              {draft.diamond_clarity && <Badge variant="outline" className="text-[10px]">{draft.diamond_clarity}</Badge>}
                              {draft.sieve_size && <Badge variant="outline" className="text-[10px]">{draft.sieve_size}</Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="p-2">
                            <Input type="number" step="0.001" className="h-9 rounded-lg text-xs font-medium bg-white border-gray-200" value={draft.expected_gold_weight_g} onChange={(e) => updateDraftItem(draft.id, 'expected_gold_weight_g', e.target.value)} />
                          </TableCell>
                          <TableCell className="p-2">
                            <Input type="number" step="0.001" className="h-9 rounded-lg text-xs font-medium bg-white border-gray-200" value={draft.expected_diamond_weight_cts} onChange={(e) => updateDraftItem(draft.id, 'expected_diamond_weight_cts', e.target.value)} />
                          </TableCell>
                          <TableCell className="p-2">
                            <div className="flex flex-wrap gap-1.5">
                              {draft.custom_order_id && <Badge variant="secondary" className="bg-purple-50 text-purple-700 text-[9px] uppercase font-bold">Custom</Badge>}
                              {draft.is_repair && <Badge variant="secondary" className="bg-amber-50 text-amber-700 text-[9px] uppercase font-bold">Repair</Badge>}
                              {draft.store_restock_id && <Badge variant="secondary" className="bg-blue-50 text-blue-700 text-[9px] uppercase font-bold">Restock</Badge>}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="p-4 bg-gray-50/50 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <p className="text-xs font-semibold text-gray-500 flex items-center">
                    <AlertCircle className="w-4 h-4 mr-1.5 text-gray-400" strokeWidth={1.5} /> {draftItems.length} uncommitted item(s) in staging grid.
                  </p>
                  <Button onClick={saveDraftsToDatabase} disabled={isSaving} className="h-10 px-6 rounded-xl text-[13px] font-bold shadow-sm bg-gray-900 text-white hover:bg-gray-800 w-full sm:w-auto">
                    {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" strokeWidth={2} />}
                    Commit to Job Bag
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm border-gray-200/60 rounded-2xl overflow-hidden bg-white">
          <CardHeader className="py-4 px-5 border-b border-gray-100 bg-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <CardTitle className="text-[13px] font-bold text-gray-800">Committed Job Bag SKUs</CardTitle>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">
                {selectedPrintIds.size} Tags Selected
              </span>
              <Button onClick={handlePrint} disabled={selectedPrintIds.size === 0} size="sm" className="h-8 px-4 text-xs font-bold uppercase shadow-sm bg-blue-600 hover:bg-blue-700 text-white">
                <Printer className="w-3.5 h-3.5 mr-1.5" /> Print Tags
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <p className="text-sm font-medium text-gray-400 text-center py-8">Loading items...</p>
            ) : items.length === 0 ? (
              <div className="text-center py-12 bg-gray-50/30">
                <div className="h-12 w-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <ListPlus className="w-6 h-6 text-gray-300" strokeWidth={1.5} />
                </div>
                <p className="text-sm font-bold text-gray-600">No items committed yet.</p>
                <p className="text-xs font-medium text-gray-400 mt-1">Use the fast entry grid above to stage and add SKUs.</p>
              </div>
            ) : (
              <div className="overflow-x-auto custom-scrollbar">
                <Table>
                  <TableHeader className="bg-gray-50/80">
                    <TableRow className="border-gray-200/60 hover:bg-transparent">
                      <TableHead className="w-[50px] text-center px-2">
                        <Button variant="ghost" size="sm" onClick={togglePrintSelectAll} disabled={receivedItems.length === 0} className="h-8 w-8 p-0">
                          {isAllReceivedSelected && receivedItems.length > 0 ? <CheckSquare className="w-4 h-4 text-blue-600" /> : <Square className="w-4 h-4" />}
                        </Button>
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-widest text-gray-500 h-11 px-2">SKU Reference</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-widest text-gray-500 h-11">Category</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-widest text-gray-500 h-11 text-right">Exp Metal</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-widest text-gray-500 h-11 text-right">Exp Dia</TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-widest text-gray-500 h-11">Status / Tags</TableHead>
                      <TableHead className="w-[92px] h-11"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item: any) => {
                      const isReceived = item.status === 'received'
                      const isSelectedForPrint = selectedPrintIds.has(item.id)
                      return (
                        <TableRow key={item.id} className={`${isSelectedForPrint ? 'bg-blue-50/40' : 'hover:bg-gray-50/50'} border-gray-100`}>
                          <TableCell className="p-2 text-center align-middle">
                            {isReceived ? (
                              <Button variant="ghost" size="sm" onClick={() => togglePrintSelect(item.id)} className="h-8 w-8 p-0 hover:bg-transparent">
                                {isSelectedForPrint ? <CheckSquare className="w-4 h-4 text-blue-600" /> : <Square className="w-4 h-4 text-gray-300" />}
                              </Button>
                            ) : (
                              <span title="Item not received yet" className="inline-block px-2 opacity-30"><Square className="w-4 h-4 text-gray-200" /></span>
                            )}
                          </TableCell>
                          <TableCell className="px-2 py-3.5"><div className="font-mono font-bold text-[13px] text-gray-900">{item.sku_reference}</div></TableCell>
                          <TableCell className="py-3.5"><div className="text-[13px] font-medium text-gray-700">{item.ornament_type || '-'}</div></TableCell>
                          <TableCell className="text-[13px] text-right font-semibold text-gray-700 py-3.5">{item.expected_gold_weight_g ? `${item.expected_gold_weight_g} g` : '-'}</TableCell>
                          <TableCell className="text-[13px] text-right font-semibold text-gray-700 py-3.5">{item.expected_diamond_weight_cts ? `${item.expected_diamond_weight_cts} cts` : '-'}</TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge variant={item.status === 'pending' ? 'outline' : 'secondary'} className={`text-[9px] font-bold uppercase px-2 rounded-md ${item.status === 'received' ? 'bg-emerald-50 text-emerald-700 border-none' : 'bg-gray-50 text-gray-600 border-gray-200'}`}>{item.status}</Badge>
                              {item.gold_karat && <Badge variant="outline" className="text-[9px] font-bold px-1.5">{item.gold_karat}</Badge>}
                              {item.diamond_pieces != null && <Badge variant="outline" className="text-[9px] font-bold px-1.5">{item.diamond_pieces} pcs</Badge>}
                              {item.is_solitaire && (
                                <Badge variant="secondary" className="bg-blue-50 text-blue-700 text-[9px] font-bold border-none px-1.5">
                                  Sol: {item.solitaire_pieces || '?'}
                                </Badge>
                              )}
                              {(item.diamond_shape || item.diamond_color || item.diamond_clarity) && (
                                <Badge variant="outline" className="text-[9px] font-bold px-1.5">
                                  {[item.diamond_shape, item.diamond_color, item.diamond_clarity].filter(Boolean).join('/')}
                                </Badge>
                              )}
                              {item.sieve_size && <Badge variant="outline" className="text-[9px] font-bold px-1.5">{item.sieve_size}</Badge>}
                              {item.custom_order_id && <Badge variant="secondary" className="bg-purple-50 text-purple-700 text-[9px] uppercase font-bold border-none px-2">Custom</Badge>}
                              {item.is_repair && <Badge variant="secondary" className="bg-amber-50 text-amber-700 text-[9px] uppercase font-bold border-none px-2">Repair</Badge>}
                              {item.store_restock_id && <Badge variant="secondary" className="bg-blue-50 text-blue-700 text-[9px] uppercase font-bold border-none px-2">Restock</Badge>}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-right px-4 whitespace-nowrap">
                            {item.status === 'pending' && (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50"
                                  onClick={() => openEditPendingItem(item)}
                                  title="Edit pending item"
                                >
                                  <Pencil className="w-4 h-4" strokeWidth={1.5} />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                                  onClick={() => deleteSavedItem(item.id, item.status)}
                                  title="Delete pending item"
                                >
                                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="hidden">
          <div ref={printRef} className="print:p-0 flex flex-col">
            {itemsToPrint.map((invItem) => (
              <ItemTagPreview key={invItem.id} item={invItem} isPrintOnly={true} onClose={() => {}} />
            ))}
          </div>
        </div>
      </div>

      {/* EDIT PENDING ITEM DIALOG */}
      <Dialog open={!!editingItem} onOpenChange={(open) => !open && setEditingItem(null)}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle>Edit Pending Item</DialogTitle>
            <DialogDescription>Update specs before issuing or receiving in the Karigar tab.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">SKU Ref *</Label>
              <Input
                value={editForm.sku_reference}
                onChange={(e) => setEditForm(prev => ({ ...prev, sku_reference: e.target.value }))}
                className="font-mono uppercase"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Category</Label>
              <Input
                value={editForm.ornament_type}
                onChange={(e) => setEditForm(prev => ({ ...prev, ornament_type: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Exp. Metal (g)</Label>
              <Input
                type="number"
                step="0.001"
                value={editForm.expected_gold_weight_g}
                onChange={(e) => setEditForm(prev => ({ ...prev, expected_gold_weight_g: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Exp. Dia (ct)</Label>
              <Input
                type="number"
                step="0.01"
                value={editForm.expected_diamond_weight_cts}
                onChange={(e) => setEditForm(prev => ({ ...prev, expected_diamond_weight_cts: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Gold Karat</Label>
              <Select value={editForm.gold_karat} onValueChange={(v) => setEditForm(prev => ({ ...prev, gold_karat: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {GOLD_KARATS.map(k => (
                    <SelectItem key={k} value={k}>{k === '925 Sterling Silver' ? '925 Silver' : k}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Dia Pieces</Label>
              <Input
                type="number"
                min="0"
                value={editForm.diamond_pieces}
                onChange={(e) => setEditForm(prev => ({ ...prev, diamond_pieces: e.target.value }))}
              />
            </div>
            <div className="col-span-2 flex items-center gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editForm.is_solitaire}
                  onChange={(e) => setEditForm(prev => ({
                    ...prev,
                    is_solitaire: e.target.checked,
                    solitaire_pieces: e.target.checked ? prev.solitaire_pieces : ''
                  }))}
                />
                Solitaire
              </label>
              {editForm.is_solitaire && (
                <Input
                  type="number"
                  min="1"
                  placeholder="Solitaire pcs"
                  className="w-32 h-8 text-xs"
                  value={editForm.solitaire_pieces}
                  onChange={(e) => setEditForm(prev => ({ ...prev, solitaire_pieces: e.target.value }))}
                />
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Shape</Label>
              <Select value={editForm.diamond_shape || '__none__'} onValueChange={(v) => setEditForm(prev => ({ ...prev, diamond_shape: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="Shape" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {DIAMOND_SHAPES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Color</Label>
              <Select value={editForm.diamond_color || '__none__'} onValueChange={(v) => setEditForm(prev => ({ ...prev, diamond_color: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="Color" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {DIAMOND_COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Clarity</Label>
              <Select value={editForm.diamond_clarity || '__none__'} onValueChange={(v) => setEditForm(prev => ({ ...prev, diamond_clarity: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="Clarity" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {DIAMOND_CLARITIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold uppercase">Sieve</Label>
              <Select value={editForm.sieve_size || '__none__'} onValueChange={(v) => setEditForm(prev => ({ ...prev, sieve_size: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder="Sieve" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {SIEVE_SIZES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingItem(null)} disabled={isUpdatingItem}>Cancel</Button>
            <Button onClick={saveEditedItem} disabled={isUpdatingItem}>
              {isUpdatingItem && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {showLedgerPaper && (
        <div className="fixed inset-0 z-[100] bg-zinc-900/95 backdrop-blur-sm overflow-y-auto flex flex-col items-center py-8 custom-scrollbar">
          <div className="w-full max-w-[210mm] flex flex-col sm:flex-row justify-between gap-4 mb-4 sticky top-4 z-[110] print:hidden bg-zinc-900/80 p-3 rounded-xl backdrop-blur-md border border-zinc-800 shadow-xl">
            <Button variant="outline" className="bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-white w-full sm:w-auto" onClick={() => setShowLedgerPaper(false)}>
              <ArrowLeft className="w-4 h-4 mr-2" /> Back
            </Button>

            <div className="flex flex-wrap gap-2 items-center justify-end w-full sm:w-auto">
              <Select value={printLayout} onValueChange={(val: '2_ON_1' | '1_PER_PAGE') => setPrintLayout(val)}>
                <SelectTrigger className="w-full sm:w-[160px] h-10 bg-zinc-800 border-zinc-700 text-white text-xs font-bold focus:ring-0 z-[200]">
                  <SelectValue placeholder="Print Layout" />
                </SelectTrigger>
                <SelectContent className="border-zinc-700 bg-zinc-800 text-white z-[200]">
                  <SelectItem value="2_ON_1" className="text-xs font-medium focus:bg-zinc-700 focus:text-white cursor-pointer">2 Copies / 1 Page</SelectItem>
                  <SelectItem value="1_PER_PAGE" className="text-xs font-medium focus:bg-zinc-700 focus:text-white cursor-pointer">Separate Pages</SelectItem>
                </SelectContent>
              </Select>

              {versions.length > 0 && (
                <Select value={activeVersion} onValueChange={loadVersion}>
                  <SelectTrigger className="w-full sm:w-[180px] h-10 bg-zinc-800 border-zinc-700 text-white text-xs font-bold focus:ring-0 z-[200]">
                    <History className="w-3.5 h-3.5 mr-2" />
                    <SelectValue placeholder="Load Previous Version" />
                  </SelectTrigger>
                  <SelectContent className="border-zinc-700 bg-zinc-800 text-white z-[200]">
                    {versions.map((v, i) => (
                      <SelectItem key={v.timestamp} value={v.timestamp} className="text-xs font-medium focus:bg-zinc-700 focus:text-white cursor-pointer">
                        {i === 0 ? "Latest: " : "Saved: "} {format(new Date(v.timestamp), 'dd/MM/yyyy HH:mm')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Button variant="secondary" className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg border-none h-10" onClick={handleSaveLedgerToDatabase} disabled={isSavingLedger}>
                {isSavingLedger ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                Save Version
              </Button>
              <Button className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white shadow-lg border-none h-10" onClick={handlePrintDocument}>
                <Printer className="w-4 h-4 mr-2" /> Print Ledger
              </Button>
            </div>
          </div>

          <div ref={documentPrintRef} className="bg-white font-sans w-full max-w-[210mm] shadow-2xl shrink-0 print:shadow-none print:w-full print:p-0 print:m-0 mx-auto">
            <style type="text/css" media="print">{`
              @page { size: A4 portrait; margin: 6mm; }
            `}</style>

            <LedgerTemplate
              copyType="ORIGINAL"
              job={job}
              items={items}
              ledgerEdits={ledgerEdits}
              setLedgerEdits={setLedgerEdits}
              emptyEdits={emptyEdits}
              setEmptyEdits={setEmptyEdits}
              signatureEdits={signatureEdits}
              setSignatureEdits={setSignatureEdits}
              ledgerMeta={ledgerMeta}
              setLedgerMeta={setLedgerMeta}
            />

            {printLayout === '2_ON_1' ? (
              <div className="w-full border-b border-dashed border-gray-400 my-4 print:my-3 flex items-center justify-center relative z-20 opacity-50 print:opacity-100 print:break-inside-avoid" style={{ pageBreakInside: 'avoid' }}>
                <span className="absolute bg-white px-2 text-[8px] text-gray-500 tracking-widest uppercase font-mono">Center Cut Line</span>
              </div>
            ) : (
              <div className="print:break-before-page break-before-page" style={{ pageBreakBefore: 'always' }} />
            )}

            <LedgerTemplate
              copyType="DUPLICATE"
              job={job}
              items={items}
              ledgerEdits={ledgerEdits}
              setLedgerEdits={setLedgerEdits}
              emptyEdits={emptyEdits}
              setEmptyEdits={setEmptyEdits}
              signatureEdits={signatureEdits}
              setSignatureEdits={setSignatureEdits}
              ledgerMeta={ledgerMeta}
              setLedgerMeta={setLedgerMeta}
            />
          </div>
        </div>
      )}
    </>
  )
}