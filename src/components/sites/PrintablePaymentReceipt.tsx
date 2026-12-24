"use client";

import React from "react";
import { formatINR, formatDate, numberToWordsINR } from "@/lib/format";
import { Printer, Share2, X, Wallet } from "lucide-react";

interface PrintablePaymentReceiptProps {
  payment: any;
  company?: any;
  onClose: () => void;
}

export default function PrintablePaymentReceipt({
  payment,
  company = {
    name: "DEMO",
    legalName: "DEMO",
    gstin: "27AABCB0000B1Z5",
    phone: "+91 90000 12345",
    address: "Plot No. 42, Industrial Area, Ring Road Phase 2",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411028",
  },
  onClose,
}: PrintablePaymentReceiptProps) {
  if (!payment) return null;

  const handlePrint = () => window.print();

  const handleWhatsAppShare = () => {
    const mobile = payment.customer?.mobile || "";
    const text = `*Payment Receipt: ${payment.paymentNumber}*\nSite: ${payment.site?.siteName} (${payment.site?.siteCode})\nClient: ${payment.customer?.name}\nDate: ${formatDate(payment.date)}\nAmount Received: ${formatINR(payment.amount)}\nMode: ${payment.paymentMode}${payment.referenceNo ? `\nRef: ${payment.referenceNo}` : ""}\n\nThank you! - DEMO`;
    const cleanPhone = String(mobile).replace(/\D/g, "");
    window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white rounded-lg shadow-md overflow-hidden my-auto max-h-[95vh] flex flex-col">
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-600" />
            <span className="font-bold text-slate-800 text-sm">
              Payment Receipt Preview ({payment.paymentNumber})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleWhatsAppShare}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="printable-area flex-1 overflow-y-auto p-6 md:p-8 bg-white text-slate-800 text-xs space-y-5">
          <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/blank-logo.svg"
                alt="DEMO"
                className="h-14 w-auto object-contain"
              />
              <div>
                <h1 className="text-lg font-black text-slate-900 uppercase">
                  {company?.legalName || company?.name || "DEMO"}
                </h1>
                <p className="text-[11px] font-bold text-[#2563eb] uppercase">
                  Building Material Supply
                </p>
                <p className="text-slate-600 mt-1">
                  {company?.address}, {company?.city} - {company?.pincode}
                </p>
                <p className="text-[11px] text-slate-600">
                  GSTIN: {company?.gstin || "-"} • Ph: {company?.phone || "-"}
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="inline-block rounded border-2 border-emerald-700 px-3 py-1 font-black uppercase text-emerald-800 text-sm">
                PAYMENT RECEIPT
              </span>
              <p className="text-sm font-bold text-slate-900 mt-2">
                Receipt No: <span className="font-mono text-emerald-700">{payment.paymentNumber}</span>
              </p>
              <p className="text-xs text-slate-600">
                Date: <strong>{formatDate(payment.date)}</strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400">Received From</p>
              <p className="text-sm font-bold text-slate-900">{payment.customer?.name}</p>
              <p className="text-slate-700 font-semibold">
                Site: {payment.site?.siteName} ({payment.site?.siteCode})
              </p>
              <p className="text-slate-600">Mobile: {payment.customer?.mobile || "-"}</p>
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Amount Received</p>
              <p className="text-2xl font-black font-mono text-emerald-700">
                {formatINR(payment.amount)}
              </p>
              <p className="text-[11px] italic text-slate-600">
                {numberToWordsINR(payment.amount)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Payment Instrument & Allocation Details
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-slate-500 block text-[10px]">Payment Mode</span>
                <strong className="text-slate-900 uppercase">{payment.paymentMode}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Transaction Ref / UTR</span>
                <strong className="font-mono text-slate-900">{payment.referenceNo || "-"}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Bank / Cheque</span>
                <strong className="text-slate-900">
                  {payment.bankName || payment.chequeNo || "-"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Unallocated Advance</span>
                <strong className="font-mono text-blue-700">
                  {formatINR(payment.unallocatedAmount || 0)}
                </strong>
              </div>
            </div>
            {payment.bankDetails && (
              <p className="text-slate-600 pt-1">
                <strong>Bank Details:</strong> {payment.bankDetails}
              </p>
            )}
            {payment.notes && (
              <p className="text-slate-600">
                <strong>Notes:</strong> {payment.notes}
              </p>
            )}
          </div>

          {payment.siteAllocations && payment.siteAllocations.length > 0 && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Allocated Against Dispatches / Challans
              </h4>
              <table className="w-full border-collapse border border-slate-300 text-left">
                <thead>
                  <tr className="bg-slate-100 text-[10px] font-bold uppercase text-slate-700">
                    <th className="border border-slate-300 px-3 py-1.5">Dispatch Number</th>
                    <th className="border border-slate-300 px-3 py-1.5">Dispatch Date</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-right">Allocated Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payment.siteAllocations.map((alloc: any) => (
                    <tr key={alloc.id}>
                      <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                        {alloc.dispatch?.dispatchNumber}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5">
                        {formatDate(alloc.dispatch?.dispatchDate)}
                      </td>
                      <td className="border border-slate-300 px-3 py-1.5 text-right font-mono font-bold text-emerald-700">
                        {formatINR(alloc.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-slate-300 pt-6 flex justify-between items-end">
            <div className="text-[11px] text-slate-500">
              <p>Computer-generated receipt • DEMO — Construction Management System</p>
            </div>
            <div className="text-right pt-6">
              <p className="border-t border-slate-400 pt-1 px-4 text-[10px] font-semibold text-slate-900">
                Authorized Signatory / Cashier
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
