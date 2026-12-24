import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { recalculateSiteSummary, round2, syncSiteMaterialStock, TX_OPTIONS } from "@/lib/sites";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "edit");
    if (!authorized || !user) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { action, receivedItems, receiptNotes, receivedByName } = body;
    const op = String(action || "").toUpperCase();

    if (!["RECEIVE", "CANCEL"].includes(op)) {
      return NextResponse.json({ error: "Action must be RECEIVE or CANCEL" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const transfer = await tx.siteTransfer.findUnique({
        where: { id },
        include: {
          fromSite: true,
          toSite: true,
          items: true,
        },
      });

      if (!transfer) throw new Error("NOT_FOUND:Site transfer not found");
      if (transfer.status === "RECEIVED" || transfer.status === "CANCELLED") {
        throw new Error(`BAD_REQUEST:Transfer ${transfer.transferNumber} is already ${transfer.status}`);
      }

      if (op === "CANCEL") {
        const cancelled = await tx.siteTransfer.update({
          where: { id },
          data: { status: "CANCELLED", receiptNotes: receiptNotes?.trim() || "Cancelled" },
          include: {
            fromSite: true,
            toSite: true,
            items: { include: { product: { include: { unit: true } } } },
          },
        });

        for (const item of transfer.items) {
          await syncSiteMaterialStock(tx, transfer.fromSiteId, item.productId);
        }
        return cancelled;
      }

      // RECEIVE
      const receivedMap = new Map<string, number>();
      if (Array.isArray(receivedItems)) {
        for (const ri of receivedItems) {
          if (ri.itemId) {
            receivedMap.set(ri.itemId, round2(ri.receivedQty));
          }
        }
      }

      for (const item of transfer.items) {
        const qtyToReceive = receivedMap.has(item.id)
          ? receivedMap.get(item.id)!
          : item.dispatchedQty;

        if (qtyToReceive < 0 || qtyToReceive > item.dispatchedQty) {
          throw new Error(
            `BAD_REQUEST:Received quantity (${qtyToReceive}) must be between 0 and dispatched quantity (${item.dispatchedQty})`
          );
        }

        await tx.siteTransferItem.update({
          where: { id: item.id },
          data: { receivedQty: qtyToReceive },
        });
      }

      const now = new Date();
      const received = await tx.siteTransfer.update({
        where: { id },
        data: {
          status: "RECEIVED",
          receivedById: user.id,
          receivedByName: receivedByName?.trim() || user.name,
          receivedAt: now,
          receiptNotes: receiptNotes?.trim() || "Materials received at destination site",
        },
        include: {
          fromSite: true,
          toSite: true,
          items: { include: { product: { include: { unit: true } } } },
        },
      });

      for (const item of transfer.items) {
        await syncSiteMaterialStock(tx, transfer.fromSiteId, item.productId);
        await syncSiteMaterialStock(tx, transfer.toSiteId, item.productId);
      }

      await tx.siteLedgerEntry.create({
        data: {
          siteId: transfer.toSiteId,
          date: now,
          transactionType: "TRANSFER_IN",
          referenceNo: transfer.transferNumber,
          transferId: transfer.id,
          debit: 0,
          credit: 0,
          runningBalance: transfer.toSite.outstandingBalance,
          notes: `Internal Material Transfer Received from ${transfer.fromSite.siteName} (${transfer.fromSite.siteCode}) (Not counted as sale)`,
          createdById: user.id,
        },
      });

      await recalculateSiteSummary(tx, transfer.toSiteId);
      return received;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: op,
      module: "SITE_TRANSFER",
      recordId: updated.id,
      recordTitle: updated.transferNumber,
      details: `${op} site transfer ${updated.transferNumber}`,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    const msg = String(error.message || "");
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10) }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12) }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
