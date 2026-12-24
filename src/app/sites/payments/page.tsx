"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import SiteSubNav from "@/components/sites/SiteSubNav";
import PrintablePaymentReceipt from "@/components/sites/PrintablePaymentReceipt";
import SearchableSelect, { Option } from "@/components/ui/SearchableSelect";
import StatusBadge from "@/components/ui/StatusBadge";
import Modal from "@/components/ui/Modal";
import { formatINR, formatDate } from "@/lib/format";
import {
  Wallet,
  CheckCircle2,
  AlertCircle,
  Upload,
  Printer,
  FileText,
  ListChecks,
  ArrowRight,
} from "lucide-react";

function SitePaymentsContent() {
  const searchParams = useSearchParams();
  const initialSiteId = searchParams.get("siteId") || "";

  const [sites, setSites] = useState<any[]>([]);
  const [company, setCompany] = useState<any>(null);
  const [nextPaymentNumber, setNextPaymentNumber] = useState("REC-26/0001");
  const [payments, setPayments] = useState<any[]>([]);
  const [openDispatches, setOpenDispatches] = useState<any[]>([]);
  const [unallocatedAdvances, setUnallocatedAdvances] = useState<any[]>([]);

  // Form State
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [amount, setAmount] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankDetails, setBankDetails] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [notes, setNotes] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [proofName, setProofName] = useState("");
  const [uploading, setUploading] = useState(false);

  const [allocationType, setAllocationType] = useState<"MANUAL" | "AUTO" | "ADVANCE">("AUTO");
  const [allocMap, setAllocMap] = useState<Record<string, number>>({});

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [createdReceipt, setCreatedReceipt] = useState<any>(null);

  // Allocate existing advance modal
  const [allocAdvanceTarget, setAllocAdvanceTarget] = useState<any>(null);
  const [advAllocMap, setAdvAllocMap] = useState<Record<string, number>>({});
  const [allocatingAdvance, setAllocatingAdvance] = useState(false);

  const loadMetaAndPayments = useCallback(async () => {
    try {
      const q = new URLSearchParams();
      if (selectedSiteId) q.set("siteId", selectedSiteId);

      const [metaRes, payRes] = await Promise.all([
        fetch("/api/sites/meta"),
        fetch(`/api/sites/payments?${q.toString()}`),
      ]);
      const metaJson = await metaRes.json();
      const payJson = await payRes.json();

      if (metaJson.success) {
        setSites(metaJson.data.sites || []);
        setCompany(metaJson.data.company || null);
        setNextPaymentNumber(metaJson.data.previews?.nextPaymentNumber || "REC-26/0001");
      }
      if (payJson.success) {
        setPayments(payJson.data || []);
        setOpenDispatches(payJson.openDispatches || []);
        setUnallocatedAdvances(payJson.unallocatedAdvances || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, [selectedSiteId]);

  useEffect(() => {
    loadMetaAndPayments();
  }, [loadMetaAndPayments]);

  const selectedSite = sites.find((s) => s.id === selectedSiteId);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/sites/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok) {
        setProofUrl(json.data.url);
        setProofName(json.data.name);
      } else {
        setErrorMessage(json.error || "Proof upload failed");
      }
    } finally {
      setUploading(false);
    }
  };

  const handleAutoDistributeToManual = () => {
    let rem = Number(amount) || 0;
    const next: Record<string, number> = {};
    for (const d of openDispatches) {
      if (rem <= 0) break;
      const take = Math.min(rem, d.balanceAmount);
      if (take > 0) {
        next[d.id] = Math.round(take * 100) / 100;
        rem = Math.round((rem - take) * 100) / 100;
      }
    }
    setAllocMap(next);
  };

  const manualAllocatedSum = Object.values(allocMap).reduce((a, b) => a + (Number(b) || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!selectedSiteId) {
      setErrorMessage("Please select a construction site.");
      return;
    }
    if (!amount || amount <= 0) {
      setErrorMessage("Please enter a valid positive payment amount.");
      return;
    }
    if (allocationType === "MANUAL" && manualAllocatedSum > amount + 0.01) {
      setErrorMessage(
        `Allocated sum (${formatINR(manualAllocatedSum)}) cannot exceed received amount (${formatINR(amount)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const allocations =
        allocationType === "MANUAL"
          ? Object.entries(allocMap)
              .filter(([, amt]) => Number(amt) > 0)
              .map(([dispatchId, amt]) => ({ dispatchId, amount: Number(amt) }))
          : [];

      const res = await fetch("/api/sites/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteId: selectedSiteId,
          paymentDate,
          amount: Number(amount),
          paymentMode,
          referenceNo,
          bankName,
          bankDetails,
          chequeNo,
          chequeDate: chequeDate || undefined,
          notes,
          proofUrl,
          isAdvance: allocationType === "ADVANCE",
          autoAllocate: allocationType === "AUTO",
          allocations,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to record payment");
        setSubmitting(false);
        return;
      }

      setCreatedReceipt(json.data);
      setAmount(0);
      setReferenceNo("");
      setBankName("");
      setBankDetails("");
      setChequeNo("");
      setChequeDate("");
      setNotes("");
      setProofUrl("");
      setProofName("");
      setAllocMap({});
      await loadMetaAndPayments();
    } catch {
      setErrorMessage("Network error saving payment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAllocateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocAdvanceTarget) return;
    const allocations = Object.entries(advAllocMap)
      .filter(([, amt]) => Number(amt) > 0)
      .map(([dispatchId, amt]) => ({ dispatchId, amount: Number(amt) }));

    if (allocations.length === 0) {
      alert("Enter positive allocation amount for at least one dispatch.");
      return;
    }

    setAllocatingAdvance(true);
    try {
      const res = await fetch("/api/sites/payments/allocate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: allocAdvanceTarget.id,
          allocations,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Failed to allocate advance");
        return;
      }
      setAllocAdvanceTarget(null);
      setAdvAllocMap({});
      loadMetaAndPayments();
    } finally {
      setAllocatingAdvance(false);
    }
  };

  const siteOptions: Option[] = sites.map((s) => ({
    value: s.id,
    label: `${s.siteName} (${s.siteCode})`,
    sublabel: `${s.customer?.name} • Outst: ${formatINR(s.outstandingBalance)}`,
  }));

  return (
    <AppLayout>
      <div className="space-y-6">
        <SiteSubNav />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-[#0f172a] flex items-center gap-2">
              <Wallet className="h-6 w-6 text-emerald-600" />
              <span>Site Payment Collection & Receipt Allocation</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Collect site payments, allocate against dispatches, record advances & keep client ledgers in sync
            </p>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs">
            <span className="text-slate-500">Next Receipt #: </span>
            <strong className="font-mono text-emerald-700">{nextPaymentNumber}</strong>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Payment Entry */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              1. Site & Payment Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <SearchableSelect
                  label="Select Site"
                  placeholder="Search site..."
                  options={siteOptions}
                  value={selectedSiteId}
                  onChange={(val) => {
                    setSelectedSiteId(val);
                    setAllocMap({});
                  }}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs focus:border-[#2563eb] focus:outline-hidden"
                />
              </div>
            </div>

            {selectedSite && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <span className="text-slate-500">Client / Party (Auto-Linked): </span>
                  <strong className="text-slate-900">{selectedSite.customer?.name}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Site Net Outstanding: </span>
                  <strong
                    className={`font-mono ${
                      selectedSite.outstandingBalance > 0 ? "text-rose-600" : "text-emerald-600"
                    }`}
                  >
                    {formatINR(selectedSite.outstandingBalance)}
                  </strong>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Amount Received (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amount || ""}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  placeholder="0.00"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-base font-black font-mono text-emerald-700 focus:border-[#2563eb] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold bg-white"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI / QR</option>
                  <option value="BANK_TRANSFER">Bank Transfer (IMPS/NEFT/RTGS)</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="NEFT_RTGS">NEFT / RTGS</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Transaction Reference / UTR
                </label>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="e.g. UTR9928371 or UPI Ref"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Name (if applicable)
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. HDFC Bank / SBI"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>

              {paymentMode === "CHEQUE" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cheque Number
                    </label>
                    <input
                      type="text"
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cheque Date
                    </label>
                    <input
                      type="date"
                      value={chequeDate}
                      onChange={(e) => setChequeDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Details / Branch / Account Notes
                </label>
                <input
                  type="text"
                  value={bankDetails}
                  onChange={(e) => setBankDetails(e.target.value)}
                  placeholder="Branch, A/C last 4 digits, etc."
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Payment narration..."
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Upload Payment Proof (UPI Screenshot / Deposit Slip / Cheque Copy)
                </label>
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-emerald-600" />
                  <span>
                    {uploading
                      ? "Uploading proof..."
                      : proofName
                      ? `Uploaded: ${proofName}`
                      : "Upload Proof (PNG/JPG/PDF)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleProofUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right: Dispatch Allocation */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
                2. Invoice / Dispatch Allocation
              </h3>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "AUTO", label: "Auto FIFO" },
                  { id: "MANUAL", label: "Select Dispatches" },
                  { id: "ADVANCE", label: "Advance Only" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAllocationType(opt.id as any)}
                    className={`rounded-lg border py-2 px-2 text-xs font-bold cursor-pointer ${
                      allocationType === opt.id
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {allocationType === "AUTO" && (
                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  Automatically allocates received amount against oldest pending dispatches on this site. Any excess is kept as an Advance credit.
                </p>
              )}

              {allocationType === "ADVANCE" && (
                <p className="text-xs text-blue-700 bg-blue-50 p-3 rounded-lg border border-blue-200">
                  Records full amount as an <strong>Advance Payment</strong> on this site. It reduces net site outstanding immediately and can be allocated to future dispatches anytime.
                </p>
              )}

              {allocationType === "MANUAL" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Pending Dispatches ({openDispatches.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoDistributeToManual}
                      className="text-[11px] font-bold text-[#2563eb] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <ListChecks className="h-3 w-3" />
                      <span>Auto-fill</span>
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {openDispatches.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-400">
                        No pending dispatches for this site. Excess will be saved as advance.
                      </p>
                    ) : (
                      openDispatches.map((d) => (
                        <div key={d.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-slate-900 block">
                              {d.dispatchNumber}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {formatDate(d.dispatchDate)} • Due: {formatINR(d.balanceAmount)}
                            </span>
                          </div>
                          <input
                            type="number"
                            min="0"
                            max={d.balanceAmount}
                            step="0.01"
                            value={allocMap[d.id] || ""}
                            onChange={(e) =>
                              setAllocMap({ ...allocMap, [d.id]: Number(e.target.value) })
                            }
                            placeholder="0"
                            className="h-8 w-28 rounded border border-slate-200 px-2 text-right font-mono font-bold"
                          />
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex justify-between text-xs pt-1">
                    <span className="text-slate-500">Allocated Total:</span>
                    <strong className="font-mono text-emerald-700">{formatINR(manualAllocatedSum)}</strong>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedSiteId || !amount}
              className="flex items-center justify-center gap-2 w-full rounded-lg bg-emerald-600 p-3 text-sm font-bold text-white hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>{submitting ? "Recording Payment..." : "Save Payment & Generate Receipt"}</span>
            </button>
          </div>
        </form>

        {/* Unallocated Advances Banner */}
        {unallocatedAdvances.length > 0 && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900">
              Unallocated Advance Payments Available for {selectedSite?.siteName}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {unallocatedAdvances.map((adv) => (
                <div
                  key={adv.id}
                  className="rounded-lg bg-white border border-blue-200 p-3 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{adv.paymentNumber}</span>
                    <span className="text-slate-500 block text-[11px]">
                      {formatDate(adv.date)} • Unallocated:{" "}
                      <strong className="text-blue-700 font-mono">
                        {formatINR(adv.unallocatedAmount)}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAllocAdvanceTarget(adv);
                      setAdvAllocMap({});
                    }}
                    disabled={openDispatches.length === 0}
                    className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Allocate</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Payment History Table */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Site Payment History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Receipt #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Site & Client</th>
                  <th className="px-3 py-2">Mode & Ref</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Allocated</th>
                  <th className="px-3 py-2 text-right">Advance</th>
                  <th className="px-3 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No site payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">
                        {p.paymentNumber}
                      </td>
                      <td className="px-3 py-2">{formatDate(p.date)}</td>
                      <td className="px-3 py-2">
                        <span className="font-bold text-slate-800 block">{p.site?.siteName}</span>
                        <span className="text-[10px] text-slate-500">{p.customer?.name}</span>
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={p.paymentMode} size="sm" variant="neutral" />
                        <span className="block text-[10px] font-mono text-slate-500 mt-0.5">
                          {p.referenceNo || p.chequeNo || "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-black text-emerald-700">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatINR(p.allocatedAmount)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-blue-600">
                        {formatINR(p.unallocatedAmount)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex justify-center gap-1">
                          <button
                            onClick={() => setCreatedReceipt(p)}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                          >
                            <Printer className="h-3 w-3" />
                            <span>Receipt</span>
                          </button>
                          {p.proofUrl && (
                            <a
                              href={p.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700"
                              title="View Payment Proof"
                            >
                              <FileText className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Allocate Existing Advance Modal */}
      <Modal
        isOpen={Boolean(allocAdvanceTarget)}
        onClose={() => setAllocAdvanceTarget(null)}
        title={`Allocate Advance ${allocAdvanceTarget?.paymentNumber || ""}`}
        subtitle={`Available Advance: ${formatINR(allocAdvanceTarget?.unallocatedAmount || 0)}`}
        maxWidth="lg"
      >
        <form onSubmit={handleAllocateAdvance} className="space-y-4">
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {openDispatches.map((d) => (
              <div key={d.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-bold block">{d.dispatchNumber}</span>
                  <span className="text-[11px] text-slate-500">
                    {formatDate(d.dispatchDate)} • Pending: {formatINR(d.balanceAmount)}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  max={d.balanceAmount}
                  step="0.01"
                  value={advAllocMap[d.id] || ""}
                  onChange={(e) =>
                    setAdvAllocMap({ ...advAllocMap, [d.id]: Number(e.target.value) })
                  }
                  placeholder="0"
                  className="h-8 w-28 rounded border border-slate-200 px-2 text-right font-mono font-bold"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setAllocAdvanceTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={allocatingAdvance}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {allocatingAdvance ? "Allocating..." : "Confirm Allocation"}
            </button>
          </div>
        </form>
      </Modal>

      {createdReceipt && (
        <PrintablePaymentReceipt
          payment={createdReceipt}
          company={company}
          onClose={() => setCreatedReceipt(null)}
        />
      )}
    </AppLayout>
  );
}

export default function SitePaymentsPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="p-8 text-center text-xs text-slate-500">Loading payment collection...</div>
        </AppLayout>
      }
    >
      <SitePaymentsContent />
    </Suspense>
  );
}
