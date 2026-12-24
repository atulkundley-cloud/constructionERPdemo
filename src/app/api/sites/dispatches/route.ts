import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { calculateGSTBreakdown } from "@/lib/format";
import {
  generateUniqueSequence,
  getDateRangeFromPreset,
  recalculateSiteSummary,
  round2,
  syncSiteMaterialStock,
} from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("site_dispatch", "view");
    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to view site dispatches" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get("siteId");
    const customerId = searchParams.get("customerId");
    const status = searchParams.get("status");
    const paymentStatus = searchParams.get("paymentStatus");
    const search = (searchParams.get("search") || "").trim();
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const where: any = {};
    if (siteId && siteId !== "ALL") where.siteId = siteId;
    if (customerId && customerId !== "ALL") where.customerId = customerId;
    if (status && status !== "ALL") where.status = status;
    if (paymentStatus && paymentStatus !== "ALL") where.paymentStatus = paymentStatus;

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);
    if (dateRange) where.dispatchDate = dateRange;

    if (search) {
      where.OR = [
        { dispatchNumber: { contains: search, mode: "insensitive" } },
        { challanNumber: { contains: search, mode: "insensitive" } },
        { vehicleNumber: { contains: search, mode: "insensitive" } },
        { driverName: { contains: search, mode: "insensitive" } },
        { site: { siteName: { contains: search, mode: "insensitive" } } },
        { site: { siteCode: { contains: search, mode: "insensitive" } } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
        { items: { some: { product: { name: { contains: search, mode: "insensitive" } } } } },
      ];
    }

    const dispatches = await prisma.siteDispatch.findMany({
      where,
      include: {
        site: {
          select: {
            id: true,
            siteNumber: true,
            siteCode: true,
            siteName: true,
            address: true,
            city: true,
            state: true,
            stateCode: true,
            contactPerson: true,
            mobile: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            mobile: true,
            gstin: true,
            address: true,
            city: true,
            state: true,
            stateCode: true,
          },
        },
        items: {
          include: {
            product: { include: { unit: true } },
            warehouse: { select: { id: true, name: true, code: true } },
          },
        },
        allocations: {
          include: {
            payment: { select: { id: true, paymentNumber: true, date: true, paymentMode: true, amount: true } },
          },
        },
        returns: {
          select: { id: true, returnNumber: true, status: true, returnQuantity: true, totalAmount: true },
        },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: [{ dispatchDate: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, data: dispatches });
  } catch (error: any) {
    console.error("GET /api/sites/dispatches error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch dispatches" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("site_dispatch", "create");
    if (!authorized || !user) {
      return NextResponse.json(
        { error: "Forbidden: Insufficient permissions to create material dispatches" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const {
      siteId,
      dispatchDate,
      items,
      warehouseId: defaultWarehouseId,
      isGst,
      taxMode,
      isInterState: explicitInterState,
      vehicleNumber,
      driverName,
      challanNumber,
      remarks,
      attachmentUrl,
      attachmentName,
      idempotencyKey,
    } = body;

    if (!siteId || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Site and at least one material line item are required" },
        { status: 400 }
      );
    }

    const parsedDate = dispatchDate ? new Date(dispatchDate) : new Date();
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json({ error: "Invalid dispatch date" }, { status: 400 });
    }

    // Validate line items syntax upfront
    for (const item of items) {
      if (!item.productId) {
        return NextResponse.json({ error: "Each line item must specify a product" }, { status: 400 });
      }
      const qty = Number(item.quantity);
      if (!qty || qty <= 0) {
        return NextResponse.json(
          { error: "Dispatch quantity must be greater than 0 for all items" },
          { status: 400 }
        );
      }
      if (Number(item.rate) < 0) {
        return NextResponse.json(
          { error: "Item rate cannot be negative" },
          { status: 400 }
        );
      }
      const disc = Number(item.discountPercent || 0);
      if (disc < 0 || disc > 100) {
        return NextResponse.json(
          { error: "Discount percentage must be between 0 and 100" },
          { status: 400 }
        );
      }
    }

    if (idempotencyKey) {
      const existingByKey = await prisma.siteDispatch.findUnique({
        where: { idempotencyKey: String(idempotencyKey) },
      });
      if (existingByKey) {
        return NextResponse.json(
          { error: `Duplicate dispatch submission blocked (${existingByKey.dispatchNumber}).` },
          { status: 409 }
        );
      }
    }

    const cleanChallan = challanNumber?.trim() || null;
    if (cleanChallan) {
      const dupChallan = await prisma.siteDispatch.findFirst({
        where: {
          siteId,
          challanNumber: cleanChallan,
          status: { not: "CANCELLED" },
        },
      });
      if (dupChallan) {
        return NextResponse.json(
          {
            error: `Challan number "${cleanChallan}" already exists for this site (${dupChallan.dispatchNumber}).`,
          },
          { status: 409 }
        );
      }
    }

    const company = await prisma.company.findFirst();
    const dispatchPrefix = company?.dispatchPrefix || "DSP-26/";

    const allowNegSetting = await prisma.setting.findUnique({
      where: { key: "allow_negative_stock" },
    });
    const allowNegativeStock = allowNegSetting?.value === "true";

    const result = await prisma.$transaction(
      async (tx) => {
        const site = await tx.site.findUnique({
          where: { id: siteId },
          include: { customer: true },
        });
        if (!site) {
          throw new Error("NOT_FOUND:Selected site not found");
        }
        if (site.isArchived || site.status === "INACTIVE") {
          throw new Error("BAD_REQUEST:Cannot dispatch materials to an archived or inactive site");
        }

        const fallbackWarehouse = defaultWarehouseId
          ? await tx.warehouse.findUnique({ where: { id: defaultWarehouseId } })
          : (await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true } })) ||
          (await tx.warehouse.findFirst({ where: { isActive: true } }));

        if (!fallbackWarehouse) {
          throw new Error("BAD_REQUEST:No active warehouse/godown found for stock deduction");
        }

        const forceNonGst = isGst === false || taxMode === "NON_GST";
        const isInterState = forceNonGst
          ? false
          : explicitInterState !== undefined
            ? Boolean(explicitInterState)
            : Boolean(
              site.stateCode &&
              company?.stateCode &&
              site.stateCode.trim() !== company.stateCode.trim()
            );

        const dispatchNumber = await generateUniqueSequence(
          tx,
          "siteDispatch",
          "dispatchNumber",
          dispatchPrefix,
          4
        );

        let subtotal = 0;
        let discountAmount = 0;
        let taxableAmount = 0;
        let cgstAmount = 0;
        let sgstAmount = 0;
        let igstAmount = 0;
        let taxAmount = 0;
        let grandTotal = 0;

        const dispatchItemsData: any[] = [];
        const touchedProductIds = new Set<string>();

        for (const rawItem of items) {
          const itemWarehouseId = rawItem.warehouseId || fallbackWarehouse.id;
          const warehouse =
            itemWarehouseId === fallbackWarehouse.id
              ? fallbackWarehouse
              : await tx.warehouse.findUnique({ where: { id: itemWarehouseId } });

          if (!warehouse || !warehouse.isActive) {
            throw new Error(`BAD_REQUEST:Selected warehouse (${itemWarehouseId}) is invalid or inactive`);
          }

          const product = await tx.product.findUnique({
            where: { id: rawItem.productId },
            include: { unit: true },
          });
          if (!product || !product.isActive) {
            throw new Error(`BAD_REQUEST:Selected material/product not found or inactive`);
          }

          const qty = round2(rawItem.quantity);
          const rate =
            rawItem.rate !== undefined && rawItem.rate !== ""
              ? round2(rawItem.rate)
              : product.salePrice;
          const discountPercent = round2(rawItem.discountPercent || 0);
          const gstRate = forceNonGst
            ? 0
            : rawItem.gstRate !== undefined && rawItem.gstRate !== ""
              ? round2(rawItem.gstRate)
              : product.gstRate;

          // Read fresh warehouse stock inside transaction to prevent race/negative stock
          const warehouseStock = await tx.stock.findUnique({
            where: {
              productId_warehouseId: {
                productId: product.id,
                warehouseId: warehouse.id,
              },
            },
          });
          const availableWarehouseQty = warehouseStock?.quantity ?? 0;

          if (!allowNegativeStock) {
            if (availableWarehouseQty < qty) {
              throw new Error(
                `BAD_REQUEST:Insufficient stock in "${warehouse.name}" for "${product.name}". Available: ${availableWarehouseQty} ${product.unit?.code || ""}, Requested: ${qty}`
              );
            }
            if (product.currentStock < qty) {
              throw new Error(
                `BAD_REQUEST:Insufficient total stock for "${product.name}". Available: ${product.currentStock} ${product.unit?.code || ""}, Requested: ${qty}`
              );
            }
          }

          const breakdown = calculateGSTBreakdown({
            rate,
            quantity: qty,
            discountPercent,
            gstRate,
            isInterState,
          });

          subtotal = round2(subtotal + breakdown.lineSubtotal);
          discountAmount = round2(discountAmount + breakdown.discountAmount);
          taxableAmount = round2(taxableAmount + breakdown.taxableAmount);
          cgstAmount = round2(cgstAmount + breakdown.cgstAmount);
          sgstAmount = round2(sgstAmount + breakdown.sgstAmount);
          igstAmount = round2(igstAmount + breakdown.igstAmount);
          taxAmount = round2(taxAmount + breakdown.taxAmount);
          grandTotal = round2(grandTotal + breakdown.totalAmount);

          const newProductStock = round2(product.currentStock - qty);
          const newWarehouseStock = round2(availableWarehouseQty - qty);

          // Deduct warehouse stock atomically
          await tx.stock.upsert({
            where: {
              productId_warehouseId: {
                productId: product.id,
                warehouseId: warehouse.id,
              },
            },
            update: { quantity: newWarehouseStock },
            create: {
              productId: product.id,
              warehouseId: warehouse.id,
              quantity: newWarehouseStock,
              minStock: product.minStockLevel,
            },
          });

          // Deduct master product currentStock
          await tx.product.update({
            where: { id: product.id },
            data: { currentStock: newProductStock },
          });

          // Create traceable stock movement record
          await tx.stockMovement.create({
            data: {
              productId: product.id,
              warehouseId: warehouse.id,
              type: "SITE_DISPATCH",
              quantity: -qty,
              balanceAfter: newProductStock,
              referenceType: "SITE_DISPATCH",
              referenceId: dispatchNumber,
              reason: `Dispatched to site ${site.siteName} (${site.siteCode})${cleanChallan ? ` • Challan ${cleanChallan}` : ""}`,
              createdById: user.id,
            },
          });

          dispatchItemsData.push({
            productId: product.id,
            warehouseId: warehouse.id,
            description: product.name,
            hsnCode: product.hsnCode,
            unit: product.unit?.code || "PCS",
            quantity: qty,
            returnedQuantity: 0,
            rate,
            costPrice: product.purchasePrice || 0,
            discountPercent,
            discountAmount: breakdown.discountAmount,
            taxableAmount: breakdown.taxableAmount,
            gstRate,
            cgstAmount: breakdown.cgstAmount,
            sgstAmount: breakdown.sgstAmount,
            igstAmount: breakdown.igstAmount,
            totalAmount: breakdown.totalAmount,
          });

          touchedProductIds.add(product.id);
        }

        // Guard against rapid accidental double-click submission within 15s
        const fifteenSecsAgo = new Date(Date.now() - 15000);
        const recentDuplicate = await tx.siteDispatch.findFirst({
          where: {
            siteId: site.id,
            grandTotal,
            createdAt: { gte: fifteenSecsAgo },
            status: { not: "CANCELLED" },
          },
          select: { id: true, dispatchNumber: true },
        });
        if (recentDuplicate) {
          throw new Error(
            `CONFLICT:Identical dispatch amount (${grandTotal}) was just created (${recentDuplicate.dispatchNumber}). Duplicate prevented.`
          );
        }

        const dispatch = await tx.siteDispatch.create({
          data: {
            dispatchNumber,
            dispatchDate: parsedDate,
            siteId: site.id,
            customerId: site.customerId,
            status: "DISPATCHED",
            paymentStatus: grandTotal === 0 ? "PAID" : "UNPAID",
            isInterState,
            subtotal,
            discountAmount,
            taxableAmount,
            cgstAmount,
            sgstAmount,
            igstAmount,
            taxAmount,
            grandTotal,
            creditNoteAmount: 0,
            paidAmount: 0,
            balanceAmount: grandTotal,
            vehicleNumber: vehicleNumber?.trim()?.toUpperCase() || null,
            driverName: driverName?.trim() || null,
            challanNumber: cleanChallan,
            remarks: remarks?.trim() || null,
            attachmentUrl: attachmentUrl?.trim() || null,
            attachmentName: attachmentName?.trim() || null,
            idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
            isLocked: true,
            createdById: user.id,
            items: {
              create: dispatchItemsData,
            },
          },
          include: {
            site: true,
            customer: true,
            items: {
              include: {
                product: { include: { unit: true } },
                warehouse: true,
              },
            },
          },
        });

        // Sync site material stock per product
        for (const pid of touchedProductIds) {
          await syncSiteMaterialStock(tx, site.id, pid);
        }

        // Site-wise financial debit entry
        const newSiteRunningBalance = round2(site.outstandingBalance + grandTotal);
        await tx.siteLedgerEntry.create({
          data: {
            siteId: site.id,
            date: parsedDate,
            transactionType: "DISPATCH",
            referenceNo: dispatchNumber,
            dispatchId: dispatch.id,
            debit: grandTotal,
            credit: 0,
            runningBalance: newSiteRunningBalance,
            notes: `Material Dispatch ${dispatchNumber}${cleanChallan ? ` (Challan: ${cleanChallan})` : ""}${vehicleNumber ? ` • Vehicle: ${vehicleNumber}` : ""}`,
            createdById: user.id,
          },
        });

        await recalculateSiteSummary(tx, site.id);

        // Customer account debit (posted ONCE cleanly via LedgerEntry, no Sale duplicate)
        const freshCustomer = await tx.customer.findUnique({ where: { id: site.customerId } });
        if (freshCustomer) {
          const newCustBalance = round2(freshCustomer.currentBalance + grandTotal);
          await tx.customer.update({
            where: { id: freshCustomer.id },
            data: {
              totalSales: round2(freshCustomer.totalSales + grandTotal),
              currentBalance: newCustBalance,
            },
          });

          await tx.ledgerEntry.create({
            data: {
              entityType: "CUSTOMER",
              customerId: freshCustomer.id,
              siteId: site.id,
              siteDispatchId: dispatch.id,
              date: parsedDate,
              transactionType: "SITE_DISPATCH",
              referenceNo: dispatchNumber,
              debit: grandTotal,
              credit: 0,
              runningBalance: newCustBalance,
              notes: `Site Dispatch ${dispatchNumber} — ${site.siteName} (${site.siteCode})`,
              createdById: user.id,
            },
          });
        }

        return dispatch;
      },
      { maxWait: 15000, timeout: 35000 }
    );

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "SITE_DISPATCH",
      recordId: result.id,
      recordTitle: result.dispatchNumber,
      details: {
        siteName: result.site.siteName,
        customer: result.customer.name,
        itemCount: result.items.length,
        grandTotal: result.grandTotal,
        challanNumber: result.challanNumber,
      },
    });

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/sites/dispatches error:", error);
    const msg = String(error.message || "");
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice("NOT_FOUND:".length) }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice("BAD_REQUEST:".length) }, { status: 400 });
    }
    if (msg.startsWith("CONFLICT:")) {
      return NextResponse.json({ error: msg.slice("CONFLICT:".length) }, { status: 409 });
    }
    return NextResponse.json(
      { error: error.message || "Failed to create material dispatch" },
      { status: 500 }
    );
  }
}
