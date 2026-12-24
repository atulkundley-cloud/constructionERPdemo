"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import AppLayout from "@/components/layout/AppLayout";
import MeasurementSheetEditor from "@/components/measurement/MeasurementSheetEditor";
import { MeasurementSheetPayload } from "@/lib/measurement-sheet";

function NewMeasurementSheetContent() {
  const searchParams = useSearchParams();
  const copyFromId = searchParams.get("copyFrom");

  const [initialSheet, setInitialSheet] = useState<MeasurementSheetPayload | null>(null);
  const [loadingCopy, setLoadingCopy] = useState(Boolean(copyFromId));

  useEffect(() => {
    if (!copyFromId) {
      setLoadingCopy(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch(`/api/measurement-sheets/${copyFromId}`);
        const json = await res.json();
        if (active && json.success && json.data) {
          const src = json.data;
          setInitialSheet({
            ...src,
            id: undefined,
            sheetNumber: "",
            sheetDate: new Date().toISOString().split("T")[0],
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoadingCopy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [copyFromId]);

  if (loadingCopy) {
    return (
      <div className="p-10 text-center text-xs font-semibold text-slate-500">
        Loading template from selected sheet...
      </div>
    );
  }

  return <MeasurementSheetEditor mode="create" initialSheet={initialSheet} />;
}

export default function NewMeasurementSheetPage() {
  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="p-10 text-center text-xs font-semibold text-slate-500">
            Loading measurement sheet editor...
          </div>
        }
      >
        <NewMeasurementSheetContent />
      </Suspense>
    </AppLayout>
  );
}
