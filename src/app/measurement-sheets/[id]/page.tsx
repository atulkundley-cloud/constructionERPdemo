"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import MeasurementSheetEditor from "@/components/measurement/MeasurementSheetEditor";
import { MeasurementSheetPayload } from "@/lib/measurement-sheet";

export default function EditMeasurementSheetPage() {
  const params = useParams();
  const id = String(params?.id || "");

  const [sheet, setSheet] = useState<MeasurementSheetPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/measurement-sheets/${id}`);
        const json = await res.json();
        if (!active) return;
        if (res.ok && json.success) {
          setSheet(json.data);
        } else {
          setError(json.error || "Measurement sheet not found.");
        }
      } catch (err: any) {
        if (active) setError(err.message || "Failed to load sheet.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <AppLayout>
      {loading ? (
        <div className="p-12 text-center text-xs font-semibold text-slate-500">
          Loading measurement sheet...
        </div>
      ) : error || !sheet ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <p className="text-sm font-bold text-rose-700">
            {error || "Measurement sheet not found"}
          </p>
          <Link
            href="/measurement-sheets"
            className="inline-block rounded-lg bg-[#0f172a] px-4 py-2 text-xs font-bold text-white"
          >
            Back to Measurement Sheets
          </Link>
        </div>
      ) : (
        <MeasurementSheetEditor mode="edit" initialSheet={sheet} />
      )}
    </AppLayout>
  );
}
