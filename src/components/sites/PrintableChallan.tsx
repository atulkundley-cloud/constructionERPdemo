"use client";

import React from "react";
import { formatINR, formatDate, numberToWordsINR } from "@/lib/format";
import { Printer, Share2, X, Truck } from "lucide-react";

interface PrintableChallanProps {
  dispatch: any;
  company?: any;
  onClose: () => void;
}

export default function PrintableChallan({
  dispatch,
  company = {
    name: "DEMO",
    legalName: "DEMO",
    gstin: "27AABCB0000B1Z5",
    phone: "+91 90000 12345",
    address: "Plot No. 42, Industrial Area, Ring Road Phase 2",
    city: "Pune",
    state: "Maharashtra",
    stateCode: "27",
    pincode: "411028",
  },
  onClose,
}: PrintableChallanProps) {
  if (!dispatch) return null;

  const hasGst =
    (dispatch.taxAmount || 0) > 0 ||
    (dispatch.cgstAmount || 0) > 0 ||
    (dispatch.sgstAmount || 0) > 0 ||
    (dispatch.igstAmount || 0) > 0 ||
    Boolean(dispatch.items?.some((item: any) => (item.gstRate || 0) > 0));

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsAppShare = () => {
    const mobile = dispatch.site?.mobile || dispatch.customer?.mobile || "";
    const text = `*Delivery Challan: ${dispatch.dispatchNumber}*\nSite: ${dispatch.site?.siteName} (${dispatch.site?.siteCode})\nClient: ${dispatch.customer?.name}\nDate: ${formatDate(dispatch.dispatchDate)}${dispatch.challanNumber ? `\nChallan #: ${dispatch.challanNumber}` : ""}${dispatch.vehicleNumber ? `\nVehicle: ${dispatch.vehicleNumber}` : ""}\nItems: ${dispatch.items?.length || 0}\nTotal Value: ${formatINR(dispatch.grandTotal)}\n\nDEMO — Construction Management System`;
    const cleanPhone = String(mobile).replace(/\D/g, "");
    window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-lg shadow-md overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Controls */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#2563eb]" />
            <span className="font-bold text-slate-800 text-sm">
              Delivery Challan Preview ({dispatch.dispatchNumber})
            </span>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
              {dispatch.status}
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
              className="flex items-center gap-1.5 rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4ed8] shadow-sm cursor-pointer"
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

        {/* Printable Document */}
        <div className="printable-area flex-1 overflow-y-auto p-6 md:p-8 bg-white text-slate-800 text-xs">
          {/* Header */}
          <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/blank-logo.svg"
                alt="DEMO"
                className="h-14 w-auto object-contain shrink-0"
              />
              <div>
                <h1 className="text-lg font-black text-slate-900 uppercase tracking-tight">
                  {company?.legalName || company?.name || "DEMO"}
                </h1>
                <p className="text-[11px] font-bold text-[#2563eb] uppercase tracking-wider">
                  Building Material Supply & Site Logistics
                </p>
                <p className="text-slate-600 mt-1 max-w-md">
                  {company?.address}, {company?.city}, {company?.state} - {company?.pincode}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  <strong>GSTIN:</strong> {company?.gstin || "-"} • <strong>Phone:</strong> {company?.phone || "-"}
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="inline-block rounded border-2 border-slate-900 px-3 py-1 font-black uppercase tracking-wider text-slate-900 text-sm">
                DELIVERY CHALLAN
              </span>
              <p className="text-sm font-bold text-slate-900 mt-2">
                Dispatch No: <span className="font-mono text-[#2563eb]">{dispatch.dispatchNumber}</span>
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Date: <strong>{formatDate(dispatch.dispatchDate)}</strong>
              </p>
              {dispatch.challanNumber && (
                <p className="text-xs text-slate-600">
                  Challan Ref: <strong className="font-mono">{dispatch.challanNumber}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Site & Client + Transport Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Delivered To (Construction Site & Client)
              </p>
              <p className="font-bold text-sm text-slate-900">
                {dispatch.site?.siteName}{" "}
                <span className="font-mono text-xs text-[#2563eb]">({dispatch.site?.siteCode})</span>
              </p>
              <p className="text-slate-700 font-semibold">Client: {dispatch.customer?.name}</p>
              {dispatch.site?.address && (
                <p className="text-slate-600">
                  {dispatch.site.address}
                  {dispatch.site.city ? `, ${dispatch.site.city}` : ""}
                </p>
              )}
              <p className="text-slate-600">
                Contact: {dispatch.site?.contactPerson || "-"} • Mob: {dispatch.site?.mobile || dispatch.customer?.mobile}
              </p>
              {dispatch.customer?.gstin && (
                <p className="text-slate-600 font-mono">GSTIN: {dispatch.customer.gstin}</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Transport & Dispatch Logistics
              </p>
              <div className="flex justify-between">
                <span className="text-slate-500">Vehicle Number:</span>
                <span className="font-mono font-bold text-slate-900">{dispatch.vehicleNumber || "Not Specified"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Driver Name:</span>
                <span className="font-semibold text-slate-800">{dispatch.driverName || "Not Specified"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Challan Number:</span>
                <span className="font-mono font-semibold text-slate-800">{dispatch.challanNumber || "-"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <span className="font-bold text-slate-900">{dispatch.paymentStatus}</span>
              </div>
              {dispatch.remarks && (
                <p className="text-slate-600 pt-1 border-t border-slate-200">
                  <strong>Remarks:</strong> {dispatch.remarks}
                </p>
              )}
            </div>
          </div>

          {/* Items Table */}
          <table className="w-full border-collapse border border-slate-300 text-left mb-4">
            <thead>
              <tr className="bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                <th className="border border-slate-300 px-2 py-1.5 w-8 text-center">#</th>
                <th className="border border-slate-300 px-2 py-1.5">Material / Product</th>
                <th className="border border-slate-300 px-2 py-1.5">Godown</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">Unit</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Qty</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Rate</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Disc</th>
                {hasGst && (
                  <>
                    <th className="border border-slate-300 px-2 py-1.5 text-right">Taxable</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">GST %</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-right">Tax</th>
                  </>
                )}
                <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {dispatch.items?.map((item: any, idx: number) => {
                const tax = (item.cgstAmount || 0) + (item.sgstAmount || 0) + (item.igstAmount || 0);
                return (
                  <tr key={item.id || idx}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      <span className="font-semibold text-slate-900 block">
                        {item.description || item.product?.name}
                      </span>
                      {hasGst && item.hsnCode && (
                        <span className="text-[10px] text-slate-500 font-mono">HSN: {item.hsnCode}</span>
                      )}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-[11px]">
                      {item.warehouse?.name || "-"}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center uppercase">
                      {item.unit || item.product?.unit?.code || "PCS"}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-bold">
                      {item.quantity}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {formatINR(item.rate)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {item.discountAmount > 0 ? formatINR(item.discountAmount) : "-"}
                    </td>
                    {hasGst && (
                      <>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                          {formatINR(item.taxableAmount)}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-center">{item.gstRate}%</td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                          {formatINR(tax)}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold text-slate-900">
                      {formatINR(item.totalAmount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Totals & Amount in Words */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="rounded border border-slate-200 p-3 bg-slate-50/40">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Challan Value in Words:</p>
              <p className="font-semibold text-slate-900 mt-1 italic">
                {numberToWordsINR(dispatch.grandTotal)}
              </p>
            </div>

            <div className="rounded border border-slate-300 divide-y divide-slate-200">
              {hasGst && (
                <div className="flex justify-between px-3 py-1.5">
                  <span className="text-slate-600">Taxable Value:</span>
                  <span className="font-mono font-medium">{formatINR(dispatch.taxableAmount)}</span>
                </div>
              )}
              {hasGst && dispatch.cgstAmount > 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <span className="text-slate-600">CGST:</span>
                  <span className="font-mono">{formatINR(dispatch.cgstAmount)}</span>
                </div>
              )}
              {hasGst && dispatch.sgstAmount > 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <span className="text-slate-600">SGST:</span>
                  <span className="font-mono">{formatINR(dispatch.sgstAmount)}</span>
                </div>
              )}
              {hasGst && dispatch.igstAmount > 0 && (
                <div className="flex justify-between px-3 py-1.5">
                  <span className="text-slate-600">IGST:</span>
                  <span className="font-mono">{formatINR(dispatch.igstAmount)}</span>
                </div>
              )}
              <div className="flex justify-between px-3 py-2 bg-slate-100 font-bold text-sm text-slate-900">
                <span>Total Challan Value:</span>
                <span className="font-mono text-[#2563eb]">{formatINR(dispatch.grandTotal)}</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-emerald-700">
                <span>Paid / Credited:</span>
                <span className="font-mono font-semibold">
                  {formatINR((dispatch.paidAmount || 0) + (dispatch.creditNoteAmount || 0))}
                </span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-rose-700 font-bold">
                <span>Pending Balance:</span>
                <span className="font-mono">{formatINR(dispatch.balanceAmount)}</span>
              </div>
            </div>
          </div>

          {/* Signatures */}
          <div className="border-t border-slate-300 pt-6 grid grid-cols-3 gap-4 text-center">
            <div className="pt-8">
              <p className="border-t border-slate-400 pt-1 text-[10px] font-semibold text-slate-600">
                Driver / Carrier Signature
              </p>
            </div>
            <div className="pt-8">
              <p className="border-t border-slate-400 pt-1 text-[10px] font-semibold text-slate-600">
                Site Receiver / Supervisor Signature
              </p>
            </div>
            <div className="pt-8">
              <p className="border-t border-slate-400 pt-1 text-[10px] font-semibold text-slate-900">
                For {company?.legalName || "DEMO"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
