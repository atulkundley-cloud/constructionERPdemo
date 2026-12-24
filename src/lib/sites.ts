import { Prisma } from "@prisma/client";

export const TX_OPTIONS = {
  maxWait: 15000,
  timeout: 45000,
};

export function round2(value: number | string | null | undefined): number {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export type DateFilterPreset = "all" | "today" | "week" | "month" | "fy" | "custom";

export function getDateRangeFromPreset(
  preset: string | null | undefined,
  customStart?: string | null,
  customEnd?: string | null
): { gte?: Date; lte?: Date } | null {
  const now = new Date();
  const mode = (preset || "all").toLowerCase();

  if (mode === "all") return null;

  if (mode === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { gte: start, lte: end };
  }

  if (mode === "week") {
    const start = new Date(now);
    const day = start.getDay(); // 0=Sun, 1=Mon
    const diffToMonday = day === 0 ? -6 : 1 - day;
    start.setDate(start.getDate() + diffToMonday);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { gte: start, lte: end };
  }

  if (mode === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { gte: start, lte: end };
  }

  if (mode === "fy") {
    // Indian Financial Year: April 1 to March 31
    const month = now.getMonth(); // 0=Jan, 3=Apr
    const fyStartYear = month >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const start = new Date(fyStartYear, 3, 1, 0, 0, 0, 0);
    const end = new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999);
    return { gte: start, lte: end };
  }

  if (mode === "custom") {
    const range: { gte?: Date; lte?: Date } = {};
    if (customStart) {
      const s = new Date(customStart);
      if (!isNaN(s.getTime())) {
        s.setHours(0, 0, 0, 0);
        range.gte = s;
      }
    }
    if (customEnd) {
      const e = new Date(customEnd);
      if (!isNaN(e.getTime())) {
        e.setHours(23, 59, 59, 999);
        range.lte = e;
      }
    }
    return Object.keys(range).length > 0 ? range : null;
  }

  return null;
}

type TxClient = Prisma.TransactionClient;

/**
 * Generates a collision-free sequential code like SITE-0001, DSP-26/0001, REC-26/0005.
 */
export async function generateUniqueSequence(
  tx: TxClient,
  table:
    | "site"
    | "siteDispatch"
    | "payment"
    | "siteOtherCharge"
    | "siteMaterialReturn"
    | "siteCreditNote"
    | "siteTransfer",
  field: string,
  prefix: string,
  padLength = 4
): Promise<string> {
  const delegate = (tx as any)[table];
  const existing: Record<string, string>[] = await delegate.findMany({
    where: {
      [field]: { startsWith: prefix },
    },
    select: { [field]: true },
  });

  let maxNum = 0;
  for (const row of existing) {
    const val = row[field];
    if (typeof val === "string" && val.startsWith(prefix)) {
      const suffix = val.slice(prefix.length);
      const parsed = parseInt(suffix, 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  let candidateNum = maxNum + 1;
  while (true) {
    const candidate = `${prefix}${String(candidateNum).padStart(padLength, "0")}`;
    const collision = await delegate.findUnique({
      where: { [field]: candidate },
      select: { id: true },
    });
    if (!collision) return candidate;
    candidateNum++;
  }
}

/**
 * Recomputes cached accounting summary fields on a Site directly from committed records.
 * Total Site Debit = Opening Balance + Material Sales + Other Charges - Credit Notes
 * Net Outstanding = Total Site Debit - Allocated Payments - Applicable Credits (Unallocated Advances)
 */
export async function recalculateSiteSummary(tx: TxClient, siteId: string) {
  const site = await tx.site.findUnique({ where: { id: siteId } });
  if (!site) return null;

  const [dispatches, charges, creditNotes, approvedReturns, payments, transfersOut, transfersIn] =
    await Promise.all([
      tx.siteDispatch.findMany({
        where: { siteId, status: { not: "CANCELLED" } },
        select: { grandTotal: true, dispatchDate: true, createdAt: true },
      }),
      tx.siteOtherCharge.findMany({
        where: { siteId },
        select: { totalAmount: true, date: true },
      }),
      tx.siteCreditNote.findMany({
        where: { siteId },
        select: { totalAmount: true, date: true },
      }),
      tx.siteMaterialReturn.findMany({
        where: { siteId, status: "APPROVED" },
        select: { totalAmount: true, returnDate: true },
      }),
      tx.payment.findMany({
        where: { siteId, type: "CUSTOMER" },
        select: { amount: true, allocatedAmount: true, unallocatedAmount: true, date: true },
      }),
      tx.siteTransfer.findMany({
        where: { fromSiteId: siteId, status: { not: "CANCELLED" } },
        select: { transferDate: true },
      }),
      tx.siteTransfer.findMany({
        where: { toSiteId: siteId, status: "RECEIVED" },
        select: { receivedAt: true, transferDate: true },
      }),
    ]);

  const totalMaterialSupplied = round2(
    dispatches.reduce((acc, d) => acc + (d.grandTotal || 0), 0)
  );
  const totalOtherCharges = round2(
    charges.reduce((acc, c) => acc + (c.totalAmount || 0), 0)
  );
  const totalCreditNotes = round2(
    creditNotes.reduce((acc, cn) => acc + (cn.totalAmount || 0), 0)
  );
  const totalReturnsValue = round2(
    approvedReturns.reduce((acc, r) => acc + (r.totalAmount || 0), 0)
  );
  const totalPaymentsReceived = round2(
    payments.reduce((acc, p) => acc + (p.amount || 0), 0)
  );
  const totalAllocatedPayments = round2(
    payments.reduce((acc, p) => acc + (p.allocatedAmount || 0), 0)
  );
  const totalAdvanceBalance = round2(
    payments.reduce((acc, p) => acc + (p.unallocatedAmount || 0), 0)
  );

  const totalSiteDebit = round2(
    (site.openingBalance || 0) + totalMaterialSupplied + totalOtherCharges - totalCreditNotes
  );
  const outstandingBalance = round2(
    totalSiteDebit - totalAllocatedPayments - totalAdvanceBalance
  );

  const allDates: Date[] = [];
  dispatches.forEach((d) => allDates.push(new Date(d.dispatchDate)));
  charges.forEach((c) => allDates.push(new Date(c.date)));
  creditNotes.forEach((cn) => allDates.push(new Date(cn.date)));
  approvedReturns.forEach((r) => allDates.push(new Date(r.returnDate)));
  payments.forEach((p) => allDates.push(new Date(p.date)));
  transfersOut.forEach((t) => allDates.push(new Date(t.transferDate)));
  transfersIn.forEach((t) => allDates.push(new Date(t.receivedAt || t.transferDate)));

  const lastTransactionDate =
    allDates.length > 0
      ? new Date(Math.max(...allDates.map((d) => d.getTime())))
      : site.lastTransactionDate;

  const updated = await tx.site.update({
    where: { id: siteId },
    data: {
      totalMaterialSupplied,
      totalOtherCharges,
      totalCreditNotes,
      totalReturnsValue,
      totalPaymentsReceived,
      totalAllocatedPayments,
      totalAdvanceBalance,
      outstandingBalance,
      dispatchCount: dispatches.length,
      lastTransactionDate,
    },
  });

  return {
    site: updated,
    totalSiteDebit,
    netOutstanding: outstandingBalance,
  };
}

/**
 * Recompute site physical material stock balance for a (siteId, productId) pair.
 */
export async function syncSiteMaterialStock(
  tx: TxClient,
  siteId: string,
  productId: string
) {
  const [dispatchedItems, returnedItems, transferOutItems, transferInItems, product] =
    await Promise.all([
      tx.siteDispatchItem.findMany({
        where: {
          productId,
          dispatch: { siteId, status: { not: "CANCELLED" } },
        },
        select: { quantity: true, costPrice: true },
      }),
      tx.siteMaterialReturn.findMany({
        where: {
          siteId,
          productId,
          status: "APPROVED",
        },
        select: { returnQuantity: true },
      }),
      tx.siteTransferItem.findMany({
        where: {
          productId,
          transfer: {
            fromSiteId: siteId,
            status: { in: ["IN_TRANSIT", "RECEIVED"] },
          },
        },
        select: { dispatchedQty: true },
      }),
      tx.siteTransferItem.findMany({
        where: {
          productId,
          transfer: {
            toSiteId: siteId,
            status: "RECEIVED",
          },
        },
        select: { receivedQty: true },
      }),
      tx.product.findUnique({
        where: { id: productId },
        select: { purchasePrice: true },
      }),
    ]);

  const quantityDispatched = round2(
    dispatchedItems.reduce((sum, i) => sum + i.quantity, 0)
  );
  const quantityReturned = round2(
    returnedItems.reduce((sum, r) => sum + r.returnQuantity, 0)
  );
  const quantityTransferredOut = round2(
    transferOutItems.reduce((sum, t) => sum + t.dispatchedQty, 0)
  );
  const quantityTransferredIn = round2(
    transferInItems.reduce((sum, t) => sum + t.receivedQty, 0)
  );
  const netQuantity = round2(
    quantityDispatched - quantityReturned - quantityTransferredOut + quantityTransferredIn
  );

  const avgUnitCost =
    dispatchedItems.length > 0
      ? round2(
          dispatchedItems.reduce((sum, i) => sum + (i.costPrice || 0) * i.quantity, 0) /
            Math.max(1, quantityDispatched)
        )
      : product?.purchasePrice || 0;

  return await tx.siteMaterialStock.upsert({
    where: {
      siteId_productId: { siteId, productId },
    },
    update: {
      quantityDispatched,
      quantityReturned,
      quantityTransferredOut,
      quantityTransferredIn,
      netQuantity,
      avgUnitCost,
    },
    create: {
      siteId,
      productId,
      quantityDispatched,
      quantityReturned,
      quantityTransferredOut,
      quantityTransferredIn,
      netQuantity,
      avgUnitCost,
    },
  });
}
