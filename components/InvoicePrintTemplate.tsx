import React, { forwardRef } from 'react'
import QRCode from 'react-qr-code'
import Barcode from 'react-barcode'

export const numberToWords = (num: number) => {
  const a = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen']
  const b = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety']
  
  const format = (n: number): string => {
      if (n < 20) return a[n]
      if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '')
      if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + format(n % 100) : '')
      if (n < 100000) return format(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + format(n % 1000) : '')
      if (n < 10000000) return format(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + format(n % 100000) : '')
      return format(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 !== 0 ? ' ' + format(n % 10000000) : '')
  }
  
  if (num === 0) return 'Zero'
  const whole = Math.floor(num)
  return format(whole).trim()
}

const formatDate = (dateString: string | Date) => {
  if (!dateString) return '-';
  const d = new Date(dateString);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: '2-digit'
  });
}

const getDetailedPaymentMode = (data: any, mode: string) => {
  if (!data) return '';
  let parts = [];

  const kitty = Number(data.appliedKitty || data.kitty_payment || 0);
  const credit = Number(data.appliedCredit || data.wallet_payment || 0);
  const pointsAmt = Number(data.appliedPoints || data.loyalty_points || 0);
  const advanceAdjusted = Number(data.advance_adjusted || 0);

  if (mode === 'normal' && advanceAdjusted > 0) {
    parts.push(`ADVANCE (₹${advanceAdjusted.toLocaleString('en-IN')})`);
  }

  const pm = String(data.paymentMode || data.payment_mode || '').toUpperCase();
  
  if (pm.startsWith('SPLIT:')) {
    try {
      const splitObj = JSON.parse(data.paymentMode.replace('SPLIT:', '').trim());
      for (const [key, val] of Object.entries(splitObj)) {
        if (Number(val) > 0 && !['legacy_advance', 'kitty', 'wallet', 'loyalty_points'].includes(key)) {
          parts.push(`${key.toUpperCase()} (₹${Number(val).toLocaleString('en-IN')})`);
        }
      }
    } catch (e) {
      parts.push('SPLIT PAYMENT');
    }
  } else if (pm && !['WALLET / LOYALTY', 'ADVANCE / SETTLED', 'SPLIT / COMBINED'].includes(pm)) {
     let payableToday = 0;
     
     if (mode === 'custom') {
        const customAdv = Number(data.advancePayment || data.customOrder?.advancePayment || data.advance_paid || 0);
        payableToday = Math.max(0, customAdv - kitty - credit - pointsAmt);
     } else if (mode === 'repair') {
        const repairAdv = Number(data.repair?.advancePaid || 0);
        payableToday = Math.max(0, repairAdv - kitty - credit - pointsAmt);
     } else {
        payableToday = Math.max(0, (data.finalTotal || data.final_total || 0) - advanceAdjusted - kitty - credit - pointsAmt);
     }
     
     if (payableToday > 0) {
       parts.push(`${pm} (₹${payableToday.toLocaleString('en-IN')})`);
     } else if (payableToday === 0 && parts.length === 0) {
       return 'SETTLED IN FULL';
     }
  }

  return parts.join(' + ') || pm || 'N/A';
}

interface InvoicePrintTemplateProps {
  data: any;
  copyLabel?: string; 
  taxIdPreference?: 'PAN' | 'GSTIN';
}

const InfoRow = ({ label, value }: { label: string, value: any }) => {
  const cleanLabel = label.replace(/\s*:\s*$/, '');
  
  return (
    <div className="grid grid-cols-[85px_12px_1fr] items-start text-[13px] leading-tight mb-2">
      <span className="font-bold text-slate-900">{cleanLabel}</span>
      <span className="font-bold text-slate-900 text-center">:</span>
      <span className="text-slate-900 font-bold uppercase pl-1">{value || '-'}</span>
    </div>
  );
}

export const InvoicePrintTemplate = forwardRef<HTMLDivElement, InvoicePrintTemplateProps>(
  ({ data, copyLabel, taxIdPreference = 'PAN' }, ref) => {
    if (!data) return null

    const mode = data.mode || 'normal'
    const isEstimate = mode === 'estimate' 
    
    const chargeType = data.estimateChargeType || 'tax';
    const customOrder = data.customOrder
    const repair = data.repair 
    const returnDetails = data.returnDetails

    const subtotal = data.subtotal || 0
    const manualDiscount = data.discountAmount || 0
    const referralDiscount = data.referralDiscount || 0
    const appliedPoints = data.appliedPoints || 0
    const appliedKitty = data.appliedKitty || 0
    const appliedCredit = data.appliedCredit || 0
    
    const taxableValue = data.taxableValue || 0
    const cgstAmount = data.cgstAmount || 0
    const sgstAmount = data.sgstAmount || 0
    const roundOff = data.roundOffAmount || data.roundOff || 0 

    const exchangeVal = data.exchangeValue || 0
    const exchangeNoteText = String(data.exchangeNotes || data.exchange_notes || '');
    let exchangeDiscountSuffix = data.exchangeDiscountMeta?.label || '';
    if (!exchangeDiscountSuffix && exchangeNoteText) {
      const lower = exchangeNoteText.toLowerCase();
      if (lower.includes('voucher & manual')) exchangeDiscountSuffix = 'with Voucher & Manual Discount';
      else if (lower.includes('voucher discount')) exchangeDiscountSuffix = 'with Voucher Discount';
      else if (lower.includes('manual discount')) exchangeDiscountSuffix = 'with Manual Discount';
    }
    const exchangeCreditLabel = exchangeDiscountSuffix
      ? `Exchange Credit (${exchangeDiscountSuffix})`
      : 'Exchange Credit';
    const handlingFee = data.handlingFee || 0
    const effectiveVoucherCredit = data.voucherAmount || 0 

    const cartAdvance = data.items?.reduce((sum: number, item: any) => sum + (Number(item.advance_paid) || 0), 0) || 0;
    
    const customAdvancePaid = Number(data.advancePayment || customOrder?.advancePayment || data.advance_paid || 0);
    const advanceAdjusted = Number(data.advance_adjusted || 0);
    const totalSettlements = appliedKitty + appliedCredit + appliedPoints;
    
    const netBalanceDue = Math.max(0, (data.finalTotal || data.final_total || 0) - appliedKitty - appliedCredit - advanceAdjusted);
    const customEstimatedBalance = data.balanceDue ?? Math.max(0, (data.finalTotal || 0) - customAdvancePaid - totalSettlements);

    const isSilverInvoice = (data.items?.some((item: any) => 
      String(item.item_category || '').toLowerCase().includes('silver') || 
      String(item.purity || '').toLowerCase().includes('silver') ||
      String(item.purity_karat || '').toLowerCase().includes('silver')
    )) || (mode === 'custom' && customOrder && (
      String(customOrder.metal_type || '').toLowerCase().includes('silver') ||
      String(customOrder.category || '').toLowerCase().includes('silver')
    )) || false;

    const activeBrand = isSilverInvoice ? "Soul Natural Diamond Jewellery" : "Pavitram Diamond Jewellery";
    const activeCompany = isSilverInvoice ? "Ossam Jewels" : "Ossam Jewels";
    const activeLogo = isSilverInvoice ? (data.branch?.soul_logo_url || "/sol-logo.png") : "/pavitram-logo.png";
    const activeSignatory = isSilverInvoice ? "For SOUL JEWELS" : "For OSSAM JEWELS";
    
    const themeTextPrimary = isEstimate ? 'text-slate-900' : isSilverInvoice ? 'text-[#5e17ae]' : 'text-[#B254A3]';
    const themeBgPrimary = isEstimate ? 'bg-slate-800 text-white' : isSilverInvoice ? 'bg-[#5e17ae] text-white' : 'bg-[#E8A5D8] text-white';
    const themeTextSecondary = isSilverInvoice ? 'text-[#5e17ae]' : 'text-[#A85B9D]';
    const themeBoxBg = isEstimate ? 'bg-slate-50 border-slate-300' : isSilverInvoice ? 'bg-[#5e17ae]/5 border-[#5e17ae]/20' : 'bg-[#FDF2F8] border-[#F3D9EB]';
    const themeBoxBorder = isEstimate ? 'border-slate-300' : isSilverInvoice ? 'border-[#5e17ae]/20' : 'border-[#F3D9EB]';

    let docTitle = "TAX INVOICE" 
    let docNoLabel = "Invoice No."
    
    let defaultLegalDisclaimer = isSilverInvoice
      ? (data.branch?.soul_legal_disclaimer || data.invoiceNote || "We hereby certify that my/our registration certificate under the Maharashtra Value Added Tax Act 2002 is in force on the date on which the sale of the goods specified in this Tax Invoice is made by me/us. The silver and diamonds herein invoiced have been purchased from legitimate sources not involved in funding conflict. Subject to Mumbai Jurisdiction.")
      : (data.branch?.legal_disclaimer || data.invoiceNote || "We hereby certify that my/our registration certificate under the Maharashtra Value Added Tax Act 2002 is in force on the date on which the sale of the goods specified in this Tax Invoice is made by me/us and that the transaction of sale covered by this Tax Invoice has been effected by me/us and it shall be accounted for in the turnover of sales while filing of return and the due tax, if payable on the sale has been paid or shall be paid. The diamonds herein invoiced have been purchased from legitimate sources not involved in funding conflict and in compliance with United Nations resolutions. The seller hereby guarantees that these diamonds are conflict free. Subject to Mumbai Jurisdiction.");

    let legalDisclaimer = defaultLegalDisclaimer;

    if (isEstimate) {
      docTitle = "PROFORMA ESTIMATE"
      docNoLabel = "Estimate No."
      legalDisclaimer = "ESTIMATE ONLY: This document is a proforma quotation intended for rough estimation purposes only. It does not represent a completed sale, nor does it confirm the final availability or fixed price of the items listed (subject to live gold rates). This document cannot be used for accounting purposes, and cannot be used to claim Input Tax Credit (ITC). No tax has been collected."
    } else if (mode === 'challan') {
      docTitle = "DELIVERY CHALLAN"
      docNoLabel = "Challan No."
      legalDisclaimer = "DELIVERY CHALLAN: Goods transferred on an approval/memo basis. This is not a tax invoice and does not represent a sale. No statutory charges have been collected. The goods listed herein remain the sole property of the company until a formal Tax Invoice is generated and full payment is received. The receiver holds the goods in trust and is legally responsible for any damage, loss, or theft."
    } else if (mode === 'custom') {
      docTitle = "ADVANCE RECEIPT"
      docNoLabel = "Receipt No."
      legalDisclaimer = "ADVANCE RECEIPT: This document acknowledges the receipt of an advance payment for custom fabrication. The estimated total value provided is provisional. Final pricing will be strictly based on the exact physical weight of the metal and diamonds, plus applicable making charges and statutory charges, calculated at the time of final delivery."
    } else if (mode === 'repair') {
      docTitle = "REPAIR INTAKE RECEIPT"
      docNoLabel = "Ticket No."
      legalDisclaimer = "REPAIR ACKNOWLEDGEMENT: We acknowledge receipt of customer property for repair/polishing. While every care is taken, the company is not responsible for minor weight loss due to polishing or stones coming loose due to old settings. Present this original receipt for collection. Items not collected within 90 days are subject to storage fees. Subject to Mumbai Jurisdiction."
    } else if (mode === 'return') {
      docTitle = "BUYBACK VOUCHER"
      docNoLabel = "Voucher No."
      legalDisclaimer = "BUYBACK VOUCHER: We acknowledge the receipt of the returned item(s) listed above. The valuation is based on standard buyback policies and current market rates. The total refund amount constitutes full and final settlement for the surrendered items. Ownership of the item transfers back to the company."
    }

    const hasHsnColumn = mode === 'normal' || mode === 'return';
    const tableColCount = hasHsnColumn ? 7 : 6;

    let itemsToRender = data.items || [];
    if (mode === 'return' && returnDetails) {
        if (returnDetails.selectedSystemItems && returnDetails.selectedSystemItems.length > 0) {
            itemsToRender = returnDetails.selectedSystemItems.map((i: any) => ({
                ...i.inventory_items, 
                mrp: i.rate,
                qty: 1, 
                is_return: true,
                purity_karat: i.inventory_items?.purity_karat || '22K'
            }));
        } else if (returnDetails.physicalDetails) {
            itemsToRender = [{
                ...returnDetails.physicalDetails,
                mrp: returnDetails.articleCost,
                qty: 1,
                barcode: 'OLD-GOLD',
                is_return: true
            }];
        }
    }

    const currentItemCount = itemsToRender.length || 0;
    const emptyRowsToFill = Math.max(0, 2 - currentItemCount); 

    const branchGstin = data.branch?.gstin || '27AAOPM1004A1ZB';
    const branchPan = branchGstin.length >= 12 ? branchGstin.substring(2, 12) : 'AAOPM1004A';

    const guaranteeText = isSilverInvoice
      ? (data.branch?.soul_exchange_policy_text || "* Lifetime 100% Exchange guarantee. And Lifetime 60% Buyback on actual paid amount.")
      : (data.branch?.exchange_policy_text || "* Lifetime 100% Exchange guarantee. And Lifetime 70% Buyback on actual paid amount.");

    const bannerImage = isSilverInvoice
      ? (data.branch?.soul_invoice_banner_url || data.soulBannerUrl || "https://mfdjlbvqfbujipihehpt.supabase.co/storage/v1/object/public/brand-assets/soul-banner.jpg")
      : (data.branch?.invoice_banner_url || data.bannerUrl || "https://mfdjlbvqfbujipihehpt.supabase.co/storage/v1/object/public/brand-assets/invoice-banner2.jpg");

    // ✨ CRITICAL FIX: Smartly read the toggle state directly from the draftData payload
    // This makes it work flawlessly for live draft previews even if the parent didn't pass the prop down.
    const renderTaxIdentifier = () => {
      const customerGstin = data.customer_gstin || data.customer?.gstin;
      const customerPan = data.customer_pan || data.customer?.pan_no;

      // Prioritize the data payload (draftData / DB) -> then fallback to component prop -> then PAN
      const activePref = data.tax_id_preference || data.taxIdPreference || taxIdPreference || 'PAN';

      if (activePref === 'GSTIN') {
        if (customerGstin) {
          return <InfoRow label="GSTIN" value={<span className="uppercase">{customerGstin}</span>} />;
        }
        // ✨ FIX: Replace red error with a simple faded "-"
        return <InfoRow label="GSTIN" value={<span className="text-slate-300">-</span>} />;
      } 
      
      if (activePref === 'PAN') {
        if (customerPan) {
          return <InfoRow label="PAN No." value={<span className="uppercase">{customerPan}</span>} />;
        }
        // ✨ FIX: Replace red error with a simple faded "-"
        return <InfoRow label="PAN No." value={<span className="text-slate-300">-</span>} />;
      }

      return null;
    };

    return (
      <div ref={ref} className="print-section w-[210mm] min-h-[297mm] print:min-h-0 print:h-max bg-white text-slate-800 px-8 py-4 font-sans flex flex-col box-border relative overflow-hidden shrink-0">
        
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 0; }
            
            @media print {
              html, body { 
                background: white !important; 
                -webkit-print-color-adjust: exact !important; 
                print-color-adjust: exact !important; 
              }

              header, nav, footer, aside, .sidebar {
                display: none !important;
              }

              .print-section {
                position: absolute !important;
                top: 0 !important;
                left: 0 !important;
                width: 100vw !important;
                min-height: 100vh !important;
                background: white !important;
                z-index: 2147483647 !important; 
                margin: 0 !important;
                padding: 10mm !important; 
                visibility: visible !important;
                display: flex !important;
              }
            }
          `}
        </style>

        {isEstimate && <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-5 z-0"><span className="text-[130px] font-black -rotate-45 whitespace-nowrap text-slate-800 tracking-widest">ESTIMATE ONLY</span></div>}
        {mode === 'challan' && <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03] z-0"><span className={`text-[100px] font-black -rotate-45 whitespace-nowrap tracking-widest ${themeTextPrimary}`}>DELIVERY CHALLAN</span></div>}
        {mode === 'repair' && <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03] z-0"><span className={`text-[120px] font-black -rotate-45 whitespace-nowrap tracking-widest ${themeTextPrimary}`}>REPAIR INTAKE</span></div>}
        {mode === 'return' && <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.04] z-0"><span className="text-[120px] font-black -rotate-45 whitespace-nowrap text-red-600 tracking-widest">RETURNED</span></div>}

        <div className="relative z-10 flex flex-col h-full">
          
          <div className="flex justify-between items-start mb-2 mt-1">
            <div className="w-32 text-left">
              {copyLabel && (
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 border border-slate-200 px-2 py-1 rounded">
                  {copyLabel}
                </span>
              )}
            </div>
            <div className="flex-1 text-center">
              <span className="text-base font-black uppercase tracking-[0.2em] text-slate-800 inline-block">
                {docTitle}
              </span>
            </div>
            <div className="w-32"></div>
          </div>

          <div className="text-center mb-2">
            <h1 className={`text-[34px] font-serif font-black tracking-widest mb-1 uppercase ${themeTextPrimary}`}>
              {activeCompany}
            </h1>
            <h2 className="text-[11px] font-bold text-slate-900 tracking-[0.25em] mb-1.5 uppercase">{activeBrand}</h2>
            {data.branch?.address ? (
               <p className="text-[13px] font-bold text-slate-700 whitespace-pre-wrap max-w-xl mx-auto leading-tight">
                 {data.branch.address}
               </p>
            ) : (
               <>
                 <p className="text-[13px] font-bold text-slate-700 leading-tight">Viral Apartment, (A) Wing, 3rd Floor, S.V. Road, Opp. Andheri Shoppers Stop,</p>
                 <p className="text-[13px] font-bold text-slate-700 leading-tight">Above Hotel Radha Krishna, Andheri West, Mumbai - 400058</p>
               </>
            )}
            <p className="text-[12px] font-bold text-slate-700 mt-0.5">
              Contact : {data.branch?.contact_number || '9322279558'}
            </p>
          </div>
          
          <div className={`w-full h-[3px] mb-3 ${isEstimate ? 'bg-slate-800' : 'bg-[#EAB308]'}`}></div>
          
          <div className="flex justify-between items-start mb-4">
            
            <div className="flex-1 pr-4 pt-0.5">
              <InfoRow label="Date" value={formatDate(data.date)} />
              <InfoRow label={docNoLabel} value={data.invoice_number} />
              
              {mode === 'custom' && customOrder?.delivery_date && (
                 <InfoRow label="Est. Delivery" value={formatDate(customOrder.delivery_date)} />
              )}
              {mode === 'repair' && repair?.delivery_date && (
                 <InfoRow label="Est. Delivery" value={formatDate(repair.delivery_date)} />
              )}
              
              <div className="mt-3 flex items-center gap-2.5">
                 <QRCode value={data.invoice_number || 'N/A'} size={40} />
                 <Barcode value={data.invoice_number || 'N/A'} width={1.1} height={30} fontSize={10} displayValue={false} margin={0} />
              </div>
            </div>
            
            <div className="flex-1 pt-0.5 flex justify-end">
              <div className="w-full max-w-[280px]">
                <InfoRow label="Name" value={data.customer?.full_name} />
                <InfoRow label="Mobile" value={data.customer?.phone} />
                
                {/* ✨ Connected Tax Identifier logic here */}
                {renderTaxIdentifier()}
                
                <InfoRow 
                  label="Address" 
                  value={
                    <div className="whitespace-pre-wrap leading-snug">
                      {data.customer?.address || data.customer?.city || '-'}
                    </div>
                  } 
                />
              </div>
            </div>
            
          </div>

          <div className="mb-3">
            {mode === 'custom' && customOrder ? (
              <table className="w-full text-sm">
                <thead className={themeBgPrimary}>
                  <tr>
                    <th className="p-2.5 text-left font-semibold rounded-tl-md">Design Reference</th>
                    <th className="p-2.5 text-left font-semibold">Ornament Category</th>
                    <th className="p-2.5 text-center font-semibold">Size</th>
                    <th className="p-2.5 text-center font-semibold">{isSilverInvoice ? 'Expected Silver Wt.' : 'Expected Gold Wt.'}</th>
                    <th className="p-2.5 text-center font-semibold rounded-tr-md">Expected Diamond Wt.</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="h-12 text-center bg-white border-b border-slate-200">
                    <td className="p-2.5 text-left font-bold text-slate-800">{customOrder.designCode}</td>
                    <td className="p-2.5 text-left font-medium text-slate-700">{customOrder.category}</td>
                    <td className="p-2.5 font-medium text-slate-700">{customOrder.size || 'N/A'}</td>
                    <td className="p-2.5 font-medium text-slate-700">{customOrder.expectedGoldWt || 'TBD'} g</td>
                    <td className="p-2.5 font-medium text-slate-700">{customOrder.expectedDiamondCts || 'TBD'} cts</td>
                  </tr>
                </tbody>
              </table>
           ) : mode === 'repair' && repair ? (
            (() => {
              const diaWt = Number(repair.diamond_weight_cts ?? repair.diamondWeight ?? 0);
              const diaClarity = repair.diamond_clarity || repair.diamondClarity;
              const diaColor = repair.diamond_color || repair.diamondColor;
              const diaShape = repair.diamond_shape || repair.diamondShape;
              const diaProps = [diaClarity, diaColor, diaShape].filter(Boolean).join(' / ');
              const defectText = repair.defect_notes || repair.defectNotes;

              return (
                <div className="space-y-3">
                  <table className="w-full text-sm">
                    <thead className={themeBgPrimary}>
                      <tr>
                        <th className="p-2.5 text-left font-semibold rounded-tl-md">Repair Item Description</th>
                        <th className="p-2.5 text-center font-semibold w-28">Gross Wt.</th>
                        <th className="p-2.5 text-center font-semibold w-32">Diamond Wt.</th>
                        <th className="p-2.5 text-center font-semibold w-24 rounded-tr-md">Purity</th>
                      </tr>
                    </thead>
                    <tbody className="border-b border-slate-200">
                      <tr className="h-16 text-center bg-white border-x border-slate-200">
                        <td className="p-2.5 text-left">
                          <p className="font-bold text-[13px] text-slate-800">
                            [{repair.purity || '22K'}] {String(repair.purity || '').toLowerCase().includes('silver') ? 'Silver Diamond Jewellery' : 'Gold Diamond Jewellery'}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-wide">
                            {repair.itemDescription || repair.item_description}
                          </p>
                        </td>
                        <td className="p-2.5 font-bold text-base text-slate-800">
                          {Number(repair.grossWeight ?? repair.gross_weight_g ?? 0).toFixed(3)} g
                        </td>
                        <td className="p-2.5">
                          <div className="font-bold text-base text-slate-800">
                            {diaWt > 0 ? `${diaWt.toFixed(2)} cts` : '--'}
                          </div>
                          {diaProps && (
                            <div className="text-[10px] font-semibold text-slate-500 uppercase mt-0.5">
                              {diaProps}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 font-semibold text-slate-700 uppercase">{repair.purity}</td>
                      </tr>
                    </tbody>
                  </table>

                  {defectText && (
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-left">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                        Defect Notes / Instructions
                      </span>
                      <p className="text-xs font-medium text-slate-800 whitespace-pre-wrap leading-snug">
                        {defectText}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()
            ) : (
              <table className="w-full text-sm">
                <thead className={themeBgPrimary}>
                  <tr>
                    <th className="p-2.5 text-center font-semibold w-12 rounded-tl-md">Sr.</th>
                    <th className="p-2.5 text-center font-semibold w-16">Image</th>
                    <th className="p-2.5 text-left font-semibold">Description</th>
                    {hasHsnColumn && <th className="p-2.5 text-center font-semibold w-20">HSN Code</th>}
                    <th className="p-2.5 text-center font-semibold w-24">{isSilverInvoice ? 'Silver Wt.' : 'Gold Wt.'}</th>
                    <th className="p-2.5 text-center font-semibold w-24">Diamond Wt.</th>
                    <th className="p-2.5 text-right font-semibold w-32 rounded-tr-md">
                      {mode === 'challan' ? 'Memo Value' : mode === 'estimate' ? 'Est. Amount' : 'Amount'}
                    </th>
                  </tr>
                </thead>
                <tbody className="align-top border-b border-slate-200"> 
                  {itemsToRender.map((item: any, idx: number) => {
                    const isRepair = !!item.repair_ticket_id;
                    const isReturn = !!item.is_return;
                    
                    const gw = item.gross_weight_g || item.gross_weight || item.gross_wt || 0;
                    const nw = item.net_weight_g || item.net_weight || item.net_wt || gw; 
                    const dw = item.total_stone_weight_cts || item.diamond_weight_cts || item.dia_wt || item.stone_weight || 0;
                    const imageUrl = item.image_url || item.image || null;
                    
                    const itemPurity = item.purity_karat || item.purity || '22K';
                    const isItemSilverMaterial = String(item.item_category || '').toLowerCase().includes('silver') || String(itemPurity).toLowerCase().includes('silver');

                    return (
                      <tr key={idx} className="bg-white border-b border-slate-100">
                        <td className="p-2.5 text-center font-bold text-slate-800 pt-3">{idx + 1}</td>
                        
                        <td className="p-2.5 text-center pt-2">
                          {imageUrl ? (
                            <img 
                              src={imageUrl} 
                              alt="Item" 
                              className="w-10 h-10 object-cover rounded mx-auto border border-slate-200" 
                              onError={(e) => { e.currentTarget.style.display = 'none' }}
                            />
                          ) : (
                            <div className="w-10 h-10 bg-slate-50 rounded mx-auto border border-slate-100 flex items-center justify-center text-[8px] text-slate-300 font-medium">N/A</div>
                          )}
                        </td>

                        <td className="p-2.5 pt-3 text-left">
                          <span className="font-bold block text-[13px] text-slate-800">
                            {isRepair ? 'Repair & Maintenance Service' : `[${itemPurity}] ${isItemSilverMaterial ? 'Silver Diamond Jewellery' : 'Gold Diamond Jewellery'}`}
                          </span>
                          <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                            {isReturn ? item.itemDescription : `Qty: ${item.quantity || item.qty || 1} Pcs`}
                          </span>
                        </td>
                        {hasHsnColumn && <td className="p-2.5 text-center font-mono text-[11px] font-bold text-slate-600 pt-3">{item.hsn_code || (isRepair ? '9987' : '7113')}</td>}
                        
                        <td className="p-2.5 text-center font-medium text-slate-700 pt-3">
                          {nw ? Number(nw).toFixed(3) : '--'} g
                        </td>
                        <td className="p-2.5 text-center font-medium text-slate-700 pt-3">
                          {dw ? Number(dw).toFixed(2) : '--'} cts
                        </td>
                        
                        <td className="p-2.5 text-right font-bold text-slate-800 pt-3">₹ {item.mrp?.toLocaleString('en-IN')}</td>
                      </tr>
                    );
                  })}
                  {[...Array(emptyRowsToFill)].map((_, i) => (
                     <tr key={`filler-${i}`} className="bg-white border-b border-slate-100 h-8">
                        {Array.from({ length: tableColCount }).map((_, colIdx) => <td key={colIdx} className="p-2.5"></td>)}
                     </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className={`flex rounded-xl overflow-hidden mb-2 border ${themeBoxBg}`}>
            <div className={`w-1/2 p-3 flex flex-col justify-between border-r ${themeBoxBorder}`}>
              {mode === 'normal' ? (
                <div className="text-[11px] font-bold text-slate-600 uppercase space-y-1 tracking-wider">
                   <p>PAN NO. : {branchPan}</p>
                   <p>GST TIN NO.: {branchGstin}</p>
                   {data.paymentMode && (
                     <p className="text-slate-800 mt-2">PAYMENT MODE: <span className="text-slate-900 font-black tracking-tight">{getDetailedPaymentMode(data, mode)}</span></p>
                   )}
                </div>
              ) : (
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider space-y-1">
                   <p>Not a Tax Invoice</p>
                   <p>For Internal / Estimation Use Only</p>
                   {data.paymentMode && (
                     <p className="text-slate-500 mt-2">MODE: <span className="text-slate-600 font-black tracking-tight">{getDetailedPaymentMode(data, mode)}</span></p>
                   )}
                </div>
              )}

              <div className={`mt-2 p-2 rounded-lg flex items-center shadow-sm ${isEstimate ? 'bg-white border border-slate-200' : 'bg-white'}`}>
                <span className="text-[10px] font-bold text-slate-800 uppercase mr-3 shrink-0">Amt. In Words :</span> 
                <span className="text-[11px] font-bold text-slate-800 uppercase leading-tight tracking-wide">
                  Rupees {numberToWords(
                    mode === 'custom' ? customAdvancePaid :
                    mode === 'return' ? Number(returnDetails?.calculatedRefund || data.finalTotal || 0) : 
                    netBalanceDue 
                  )} Only
                </span>
              </div>
            </div>

            <div className={`w-1/2 p-3 space-y-1.5 text-sm font-semibold text-slate-800 ${isEstimate ? 'bg-white' : 'bg-white/40'}`}>
              
              {mode === 'custom' && customOrder ? (
                <>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>Estimated Base Value</span>
                    <span>₹ {subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  
                  {manualDiscount > 0 && (
                    <div className={`flex justify-between ${themeTextSecondary}`}>
                      <span>Discount Applied</span>
                      <span>- ₹ {manualDiscount.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {exchangeVal > 0 && (
                    <div className={`flex justify-between ${themeTextSecondary}`}>
                      <span>{exchangeCreditLabel}</span>
                      <span>- ₹ {exchangeVal.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  
                  {effectiveVoucherCredit > 0 && (
                    <div className={`flex justify-between ${themeTextSecondary}`}>
                      <span>Voucher Credit {handlingFee > 0 ? `(Post ₹${handlingFee} Fee)` : ''}</span>
                      <span>- ₹ {effectiveVoucherCredit.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {referralDiscount > 0 && (
                    <div className={`flex justify-between ${themeTextSecondary}`}>
                      <span>Referral Discount (10%)</span>
                      <span>- ₹ {referralDiscount.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {appliedPoints > 0 && (
                    <div className={`flex justify-between ${themeTextSecondary}`}>
                      <span>Loyalty Points (Pre-Tax)</span>
                      <span>- ₹ {appliedPoints.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  <div className="flex justify-between border-t border-slate-200 pt-1 mt-1 text-slate-800 font-semibold">
                    <span>Estimated Taxable Value</span>
                    <span>₹ {taxableValue.toLocaleString('en-IN')}</span>
                  </div>
                  
                  <div className="flex justify-between text-xs text-slate-600 mt-1">
                    <span>Estimated CGST (1.5%)</span>
                    <span>+ ₹ {cgstAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600 pb-1">
                    <span>Estimated SGST (1.5%)</span>
                    <span>+ ₹ {sgstAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                  </div>
                  
                  <div className="flex justify-between py-1.5 mt-1 border-t border-slate-300 text-lg font-black text-slate-900">
                    <span>Total Estimated Amount</span>
                    <span>₹ {(data.finalTotal || 0).toLocaleString('en-IN')}</span>
                  </div>
                  
                  {data.advance_history?.length > 0 ? (
                    <div className="pt-1 mt-1 border-t border-slate-200 space-y-0.5">
                      {data.advance_history.map((adv: any, i: number) => (
                        <div key={i} className="flex justify-between items-center text-emerald-700 text-xs font-medium">
                          <span>
                            {i === 0 ? 'Initial Advance' : `Addl. Advance #${i}`} ({String(adv.mode || 'CASH').toUpperCase()}) • {formatDate(adv.date)}
                          </span>
                          <span className="tabular-nums font-bold">- ₹ {Number(adv.amount || 0).toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                      {data.advance_history.length > 1 && (
                        <div className="flex justify-between text-emerald-700 font-bold text-xs pt-1 border-t border-dashed border-emerald-200">
                          <span>Total Advance Received</span>
                          <span>- ₹ {customAdvancePaid.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                    </div>
                  ) : customAdvancePaid > 0 ? (
                    <div className="flex justify-between text-emerald-600 font-bold mt-1">
                      <span>Advance Received</span>
                      <span>- ₹ {customAdvancePaid.toLocaleString('en-IN')}</span>
                    </div>
                  ) : null}

                  {appliedKitty > 0 && (
                    <div className="flex justify-between items-center text-purple-600 font-bold mt-1">
                      <span>Less: Kitty Payment</span>
                      <span>- ₹ {appliedKitty.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  
                  {appliedCredit > 0 && (
                    <div className="flex justify-between items-center text-emerald-600 font-bold mt-1">
                      <span>Less: Store Credit</span>
                      <span>- ₹ {appliedCredit.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  
                  <div className="flex justify-between pt-1.5 mt-1.5 border-t border-slate-300 text-sm font-bold text-[#881798]">
                    <span>Est. Balance on Pickup</span>
                    <span>₹ {customEstimatedBalance.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="text-[8px] text-slate-500 font-medium italic mt-2 leading-tight">
                    * Note: All amounts listed are estimates and not a final bill. Exact values and taxes will be recalculated upon fabrication and delivery.
                  </div>
                </>
              ) : mode === 'repair' && repair ? (
                <>
                  <div className="flex justify-between text-slate-600"><span>Estimated Cost (Approx)</span><span>₹ {Number(repair.estimatedCost || 0).toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between py-2 mt-2 border-t border-slate-300 text-xl font-black text-slate-900"><span>Advance Received</span><span>₹ {data.finalTotal?.toLocaleString('en-IN')}</span></div>
                </>
             ) : mode === 'return' && returnDetails ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Gross Valuation</span>
                  <span>₹ {Number(returnDetails.articleCost || returnDetails.grossValue || 0).toLocaleString('en-IN')}</span>
                </div>
                
                {Number(returnDetails.discountApplied || returnDetails.deductionAmount) > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>Deductions</span>
                    <span>- ₹ {Number(returnDetails.discountApplied || returnDetails.deductionAmount).toLocaleString('en-IN')}</span>
                  </div>
                )}
                
                <div className="flex justify-between py-2 mt-2 border-t border-slate-300 text-xl font-black text-slate-900">
                  <span>Net Refund Issued</span>
                  <span>₹ {Number(returnDetails.calculatedRefund || data.finalTotal || 0).toLocaleString('en-IN')}</span>
                </div>
              </>
              ) : mode === 'challan' ? (
                <div className="flex justify-between py-2 text-xl font-black text-slate-900"><span>Total Memo Value</span><span>₹ {subtotal?.toLocaleString('en-IN')}</span></div>
              ) : mode === 'estimate' ? (
                <>
                  <div className="flex justify-between"><span>Sub Total</span><span>₹ {subtotal?.toLocaleString('en-IN')}</span></div>
                  
                  {(manualDiscount > 0 || appliedPoints > 0 || referralDiscount > 0 || exchangeVal > 0 || effectiveVoucherCredit > 0) && (
                    <div className="space-y-1 mb-1">
                       {manualDiscount > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Manual Discount</span><span>- ₹ {manualDiscount?.toLocaleString('en-IN')}</span></div>}
                       {referralDiscount > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Referral Discount (10%)</span><span>- ₹ {referralDiscount?.toLocaleString('en-IN')}</span></div>}
                       {appliedPoints > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Loyalty Points Redeemed</span><span>- ₹ {appliedPoints?.toLocaleString('en-IN')}</span></div>}
                       {exchangeVal > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>{exchangeCreditLabel}</span><span>- ₹ {exchangeVal?.toLocaleString('en-IN')}</span></div>}
                       {effectiveVoucherCredit > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Voucher Credit</span><span>- ₹ {effectiveVoucherCredit?.toLocaleString('en-IN')}</span></div>}
                    </div>
                  )}

                  <div className="flex justify-between border-t border-slate-300 pt-1 mt-1"><span>Taxable Value</span><span>₹ {taxableValue?.toLocaleString('en-IN')}</span></div>
                  
                  {chargeType === 'handling' && data.estimateHandlingAmt > 0 && (
                    <div className="flex justify-between text-xs text-slate-600 mt-1">
                       <span>Handling Charges ({data.estimateHandlingPct}%)</span>
                       <span>+ ₹ {data.estimateHandlingAmt?.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {chargeType === 'tax' && (
                    <>
                      <div className="flex justify-between text-xs text-slate-600 mt-1"><span>CGST (1.5%)</span><span>+ ₹ {cgstAmount?.toLocaleString('en-IN')}</span></div>
                      <div className="flex justify-between text-xs text-slate-600 pb-1"><span>SGST (1.5%)</span><span>+ ₹ {sgstAmount?.toLocaleString('en-IN')}</span></div>
                    </>
                  )}

                  {advanceAdjusted > 0 && (
                    <div className="flex justify-between font-bold text-xs pt-1 border-t border-slate-200 mt-1">
                      <span>Advance Received</span>
                      <span>- ₹ {advanceAdjusted.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {roundOff !== 0 && (
                    <div className="flex justify-between text-xs text-slate-600 pb-1 border-b border-slate-100 mb-1">
                      <span>Round Off</span>
                      <span>{roundOff > 0 ? '+' : ''} ₹ {Math.abs(roundOff).toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex justify-between py-1.5 mt-1 border-t border-slate-800 text-xl font-black text-slate-900">
                    <span>{advanceAdjusted > 0 ? 'Net Est. Balance' : 'Estimated Total'}</span>
                    <span>₹ {Math.max(0, (data.finalTotal || 0) - advanceAdjusted).toLocaleString('en-IN')}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between"><span>Sub Total</span><span>₹ {subtotal?.toLocaleString('en-IN')}</span></div>
                  
                  {(manualDiscount > 0 || appliedPoints > 0 || referralDiscount > 0 || exchangeVal > 0 || effectiveVoucherCredit > 0) && (
                    <div className="space-y-1 mb-1">
                       {manualDiscount > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Manual Discount</span><span>- ₹ {manualDiscount?.toLocaleString('en-IN')}</span></div>}
                       {referralDiscount > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Referral Discount (10%)</span><span>- ₹ {referralDiscount?.toLocaleString('en-IN')}</span></div>}
                       {appliedPoints > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Loyalty Points Redeemed</span><span>- ₹ {appliedPoints?.toLocaleString('en-IN')}</span></div>}
                       {exchangeVal > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>{exchangeCreditLabel}</span><span>- ₹ {exchangeVal?.toLocaleString('en-IN')}</span></div>}
                       {effectiveVoucherCredit > 0 && <div className={`flex justify-between ${themeTextSecondary}`}><span>Voucher Credit</span><span>- ₹ {effectiveVoucherCredit?.toLocaleString('en-IN')}</span></div>}
                    </div>
                  )}
                  
                  <div className="flex justify-between border-t border-slate-300 pt-1 mt-1"><span>Taxable Value</span><span>₹ {taxableValue?.toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between text-xs text-slate-600 mt-1"><span>CGST (1.5%)</span><span>+ ₹ {cgstAmount?.toLocaleString('en-IN')}</span></div>
                  <div className="flex justify-between text-xs text-slate-600 pb-1"><span>SGST (1.5%)</span><span>+ ₹ {sgstAmount?.toLocaleString('en-IN')}</span></div>

                  {roundOff !== 0 && (
                    <div className="flex justify-between text-xs text-slate-600 pb-1 border-b border-slate-100 mb-1">
                      <span>Round Off</span>
                      <span>{roundOff > 0 ? '+' : ''} ₹ {Math.abs(roundOff).toFixed(2)}</span>
                    </div>
                  )}

                  <div className="flex justify-between py-1 mt-1 border-t border-slate-800 text-lg font-black text-slate-900">
                    <span>Gross Invoice Value</span>
                    <span>₹ {(data.finalTotal || data.final_total || 0).toLocaleString('en-IN')}</span>
                  </div>

                  {(appliedKitty > 0 || appliedCredit > 0 || advanceAdjusted > 0) && (
                    <div className="pt-1 space-y-0.5 border-t border-slate-200 mt-0.5">
                      {data.advance_history?.length > 0 ? (
                        data.advance_history.map((adv: any, i: number) => (
                          <div key={i} className="flex justify-between items-center text-slate-500 italic text-xs">
                            <span>Less: Advance ({adv.mode}) on {formatDate(adv.date)}</span>
                            <span className="tabular-nums">- ₹{Number(adv.amount).toLocaleString('en-IN')}</span>
                          </div>
                        ))
                      ) : advanceAdjusted > 0 ? (
                         <div className="flex justify-between items-center text-slate-500 italic text-[11px]">
                            <span>Less: Advance Received</span>
                            <span className="tabular-nums">- ₹{advanceAdjusted.toLocaleString('en-IN')}</span>
                          </div>
                      ) : null}

                      {appliedKitty > 0 && (
                        <div className="flex justify-between text-[11px] font-bold text-[#A85B9D]">
                          <span>Kitty Payment Applied</span>
                          <span>- ₹ {appliedKitty.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                      {appliedCredit > 0 && (
                        <div className="flex justify-between text-[11px] font-bold text-[#A85B9D]">
                          <span>Store Credit Applied</span>
                          <span>- ₹ {appliedCredit.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                      
                      <div className="flex justify-between py-1 mt-0.5 border-t border-slate-300 text-base font-black text-slate-900">
                        <span>Net Balance Due</span>
                        <span>₹ {netBalanceDue.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="mt-auto flex flex-col shrink-0">
            <div className="grid grid-cols-3 items-end text-sm font-bold mb-1.5 mt-2 relative">
              <div className="text-center px-6 relative">
                <div className="border-t border-black pt-1 text-[11px] uppercase tracking-wider">
                  {(mode === 'repair' || mode === 'return') ? 'Customer Signature' : 'Customer / Receiver Signature'}
                </div>
              </div>
              <div className="text-center flex flex-col items-center justify-center z-10">
                <img 
                  src={activeLogo} 
                  alt={activeBrand} 
                  className={`h-24 mx-auto opacity-90 object-contain ${isEstimate ? 'grayscale' : ''}`} 
                  onError={(e) => e.currentTarget.style.display = 'none'} 
                />
              </div>
              <div className="text-center px-6">
                <p className="mb-4 text-[10px] text-slate-800 uppercase tracking-wider font-bold">{activeSignatory}</p>
                <div className="border-t border-black pt-1 text-[11px] uppercase tracking-wider">Authorised Signatory</div>
              </div>
            </div>

            <div className={`w-full h-[3px] mt-1 mb-1.5 ${isEstimate ? 'bg-slate-800' : 'bg-[#EAB308]'}`}></div>

            <div className="pt-0.5 pb-1 flex flex-col text-left">
              {mode === 'custom' && (
                <div className="pb-1 text-[7.5px] leading-snug text-slate-700 font-bold uppercase tracking-tight">
                  <p className="underline mb-0.5">Terms & Conditions:</p>
                  <p>1) Order once placed can not be cancelled.</p>
                  <p>2) 30% will be deducted from the Total ordered Amount if order Cancelled.</p>
                  
                </div>
              )}
              {mode === 'normal' && guaranteeText && (
                 <p className="text-[7.5px] leading-snug text-justify text-slate-900 font-black uppercase tracking-tight mb-1 border-b border-slate-200 pb-0.5 inline-block w-max">
                   {guaranteeText}
                 </p>
              )}
              <p className="text-[7.5px] leading-snug text-justify text-slate-500 font-bold uppercase tracking-tight">
                {legalDisclaimer}
              </p>
            </div>

            {!isEstimate && (
              <div 
                className="w-full h-[85px] rounded-xl overflow-hidden border border-slate-200 relative shrink-0 mt-1"
                style={{ 
                   pageBreakInside: 'avoid',
                   breakInside: 'avoid'
                }}
              >
                <img 
                  src={bannerImage} 
                  alt="Promotional Banner" 
                  className="w-full h-full object-cover object-center block"
                  crossOrigin="anonymous" 
                  onError={(e) => e.currentTarget.style.display = 'none'}
                />
              </div>
            )}
            
          </div>
          
        </div>
      </div>
    )
  }
)

InvoicePrintTemplate.displayName = 'InvoicePrintTemplate'