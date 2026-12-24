import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  generateUniqueSequence,
  recalculateSiteSummary,
  round2,
  syncSiteMaterialStock,
  TX_OPTIONS,
} from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_dispatch", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const status = searchParams.get("status");

    const where: any = {};
    if (siteId && siteId !== "ALL") {
      where.OR = [{ fromSiteId: siteId }, { toSiteId: siteId }];
    }
    if (status && status !== "ALL") where.status = status;

    const transfers = await prisma.siteTransfer.findMany({
      where,
      include: {
        fromSite: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        toSite: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        items: {
          include: {
            product: { include: { unit: true } },
          },
        },
        dispatchedBy: { select: { id: true, name: true } },
        receivedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, data: transfers });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "create");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to create site transfer" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      fromSiteId,
      toSiteId,
      transferDate,
      vehicleNumber,
      driverName,
      challanNumber,
      remarks,
      receiveImmediately = false,
      receiptNotes,
      items,
    } = body;

    if (!fromSiteId || !toSiteId || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Source site, destination site, and at least one material item are required" },
        { status: 400 }
      );
    }

    if (fromSiteId === toSiteId) {
      return NextResponse.json(
        { error: "Source site and destination site must be different" },
        { status: 400 }
      );
    }

    for (const item of items) {
      if (!item.productId || !Number(item.dispatchedQty) || Number(item.dispatchedQty) <= 0) {
        return NextResponse.json(
          { error: "Each transfer item must have a valid product and positive quantity" },
          { status: 400 }
        );
      }
    }

    const parsedDate = transferDate ? new Date(transferDate) : new Date();
    const company = await prisma.company.findFirst();
    const transferPrefix = company?.transferPrefix || "TRF-26/";

    const transfer = await prisma.$transaction(async (tx) => {
      const [fromSite, toSite] = await Promise.all([
        tx.site.findUnique({ where: { id: fromSiteId } }),
        tx.site.findUnique({ where: { id: toSiteId } }),
      ]);

      if (!fromSite || !toSite) {
        throw new Error("NOT_FOUND:Source or destination site not found");
      }
      if (fromSite.isArchived || toSite.isArchived || toSite.status === "INACTIVE") {
        throw new Error("BAD_REQUEST:Cannot transfer materials involving archived or inactive sites");
      }

      const transferNumber = await generateUniqueSequence(
        tx,
        "siteTransfer",
        "transferNumber",
        transferPrefix,
        4
      );

      let totalEstimatedValue = 0;
      const transferItemsData: any[] = [];
      const touchedProductIds = new Set<string>();

      for (const rawItem of items) {
        const qty = round2(rawItem.dispatchedQty);
        const product = await tx.product.findUnique({
          where: { id: rawItem.productId },
          include: { unit: true },
        });
        if (!product) throw new Error("NOT_FOUND:Material/product not found");

        const siteStock = await tx.siteMaterialStock.findUnique({
          where: {
            siteId_productId: { siteId: fromSiteId, productId: product.id },
          },
        });
        const availableAtSite = siteStock?.netQuantity ?? 0;

        if (availableAtSite < qty) {
          throw new Error(
            `BAD_REQUEST:Insufficient material at "${fromSite.siteName}" for "${product.name}". Available on site: ${availableAtSite} ${product.unit?.code || ""}, Requested: ${qty}`
          );
        }

        const unitCost = siteStock?.avgUnitCost || product.purchasePrice || 0;
        const val = round2(unitCost * qty);
        totalEstimatedValue = round2(totalEstimatedValue + val);

        transferItemsData.push({
          productId: product.id,
          unit: product.unit?.code || "PCS",
          dispatchedQty: qty,
          receivedQty: receiveImmediately ? qty : 0,
          unitCost,
          totalValue: val,
          remarks: rawItem.remarks?.trim() || null,
        });

        touchedProductIds.add(product.id);
      }

      const created = await tx.siteTransfer.create({
        data: {
          transferNumber,
          transferDate: parsedDate,
          fromSiteId,
          toSiteId,
          status: receiveImmediately ? "RECEIVED" : "IN_TRANSIT",
          vehicleNumber: vehicleNumber?.trim()?.toUpperCase() || null,
          driverName: driverName?.trim() || null,
          challanNumber: challanNumber?.trim() || null,
          remarks: remarks?.trim() || null,
          dispatchedById: user.id,
          dispatchedAt: parsedDate,
          receivedById: receiveImmediately ? user.id : null,
          receivedByName: receiveImmediately ? user.name : null,
          receivedAt: receiveImmediately ? parsedDate : null,
          receiptNotes: receiveImmediately ? receiptNotes?.trim() || "Immediate site receipt" : null,
          totalEstimatedValue,
          items: { create: transferItemsData },
        },
        include: {
          fromSite: true,
          toSite: true,
          items: { include: { product: { include: { unit: true } } } },
        },
      });

      // Sync site material stock (Note: NEVER counted as a Sale & NEVER touches central godown Stock!)
      for (const pid of touchedProductIds) {
        await syncSiteMaterialStock(tx, fromSiteId, pid);
        if (receiveImmediately) {
          await syncSiteMaterialStock(tx, toSiteId, pid);
        }
      }

      // Log non-financial material movement in Site Ledger (debit=0, credit=0 -> does NOT inflate sales or debt)
      await tx.siteLedgerEntry.create({
        data: {
          siteId: fromSiteId,
          date: parsedDate,
          transactionType: "TRANSFER_OUT",
          referenceNo: transferNumber,
          transferId: created.id,
          debit: 0,
          credit: 0,
          runningBalance: fromSite.outstandingBalance,
          notes: `Internal Material Transfer Out to ${toSite.siteName} (${toSite.siteCode}) • Est. Value ${totalEstimatedValue} (Not counted as sale)`,
          createdById: user.id,
        },
      });

      if (receiveImmediately) {
        await tx.siteLedgerEntry.create({
          data: {
            siteId: toSiteId,
            date: parsedDate,
            transactionType: "TRANSFER_IN",
            referenceNo: transferNumber,
            transferId: created.id,
            debit: 0,
            credit: 0,
            runningBalance: toSite.outstandingBalance,
            notes: `Internal Material Transfer Received from ${fromSite.siteName} (${fromSite.siteCode}) • Est. Value ${totalEstimatedValue} (Not counted as sale)`,
            createdById: user.id,
          },
        });
      }

      await recalculateSiteSummary(tx, fromSiteId);
      if (receiveImmediately) {
        await recalculateSiteSummary(tx, toSiteId);
      }

      return created;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "SITE_TRANSFER",
      recordId: transfer.id,
      recordTitle: transfer.transferNumber,
      details: {
        fromSite: transfer.fromSite.siteName,
        toSite: transfer.toSite.siteName,
        status: transfer.status,
        itemCount: transfer.items.length,
        estimatedValue: transfer.totalEstimatedValue,
      },
    });

    return NextResponse.json({ success: true, data: transfer }, { status: 201 });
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
