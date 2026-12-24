import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { getDateRangeFromPreset, round2, TX_OPTIONS } from "@/lib/sites";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized } = await checkServerPermission("sites", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const preset = searchParams.get("preset") || "all";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const site = await prisma.site.findUnique({
      where: { id },
      include: {
        customer: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!site) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    const dateRange = getDateRangeFromPreset(preset, startDate, endDate);

    // Fetch all-time open dispatches for pending payments calculation
    const openDispatchesAll = await prisma.siteDispatch.findMany({
      where: { siteId: id, status: { not: "CANCELLED" }, balanceAmount: { gt: 0 } },
      orderBy: { dispatchDate: "asc" },
      select: {
        id: true,
        dispatchNumber: true,
        dispatchDate: true,
        grandTotal: true,
        creditNoteAmount: true,
        paidAmount: true,
        balanceAmount: true,
        paymentStatus: true,
      },
    });

    const dispatchDateWhere = dateRange ? { dispatchDate: dateRange } : {};
    const dateWhere = dateRange ? { date: dateRange } : {};
    const returnDateWhere = dateRange ? { returnDate: dateRange } : {};

    const [
      dispatches,
      payments,
      returns,
      creditNotes,
      otherCharges,
      transfersOut,
      transfersIn,
      materialStocks,
      ledgerEntries,
    ] = await Promise.all([
      prisma.siteDispatch.findMany({
        where: { siteId: id, ...dispatchDateWhere },
        include: {
          items: {
            include: {
              product: { include: { unit: true } },
              warehouse: true,
            },
          },
          allocations: {
            include: {
              payment: { select: { id: true, paymentNumber: true, date: true, paymentMode: true } },
            },
          },
        },
        orderBy: { dispatchDate: "desc" },
      }),
      prisma.payment.findMany({
        where: { siteId: id, type: "CUSTOMER", ...dateWhere },
        include: {
          siteAllocations: {
            include: {
              dispatch: { select: { id: true, dispatchNumber: true, dispatchDate: true } },
            },
          },
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: { date: "desc" },
      }),
      prisma.siteMaterialReturn.findMany({
        where: { siteId: id, ...returnDateWhere },
        include: {
          product: { include: { unit: true } },
          warehouse: true,
          dispatch: { select: { id: true, dispatchNumber: true } },
          creditNote: true,
        },
        orderBy: { returnDate: "desc" },
      }),
      prisma.siteCreditNote.findMany({
        where: { siteId: id, ...dateWhere },
        include: {
          dispatch: { select: { id: true, dispatchNumber: true } },
          materialReturn: { select: { id: true, returnNumber: true } },
        },
        orderBy: { date: "desc" },
      }),
      prisma.siteOtherCharge.findMany({
        where: { siteId: id, ...dateWhere },
        orderBy: { date: "desc" },
      }),
      prisma.siteTransfer.findMany({
        where: { fromSiteId: id },
        include: {
          toSite: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          items: { include: { product: { include: { unit: true } } } },
        },
        orderBy: { transferDate: "desc" },
      }),
      prisma.siteTransfer.findMany({
        where: { toSiteId: id },
        include: {
          fromSite: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          items: { include: { product: { include: { unit: true } } } },
        },
        orderBy: { transferDate: "desc" },
      }),
      prisma.siteMaterialStock.findMany({
        where: { siteId: id },
        include: {
          product: { include: { unit: true, category: true } },
        },
        orderBy: { product: { name: "asc" } },
      }),
      prisma.siteLedgerEntry.findMany({
        where: { siteId: id, ...dateWhere },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    // Calculate Filtered Period KPIs
    const activePeriodDispatches = dispatches.filter((d) => d.status !== "CANCELLED");
    const periodMaterialQty = round2(
      activePeriodDispatches.reduce(
        (sum, d) => sum + d.items.reduce((s2, i) => s2 + i.quantity, 0),
        0
      )
    );
    const periodSalesValue = round2(
      activePeriodDispatches.reduce((sum, d) => sum + d.grandTotal, 0)
    );
    const periodAmountReceived = round2(
      payments.reduce((sum, p) => sum + p.amount, 0)
    );
    const periodApprovedReturns = returns.filter((r) => r.status === "APPROVED");
    const periodMaterialReturnsValue = round2(
      periodApprovedReturns.reduce((sum, r) => sum + r.totalAmount, 0)
    );
    const periodMaterialReturnsQty = round2(
      periodApprovedReturns.reduce((sum, r) => sum + r.returnQuantity, 0)
    );
    const periodOtherCharges = round2(
      otherCharges.reduce((sum, c) => sum + c.totalAmount, 0)
    );
    const periodCreditNotes = round2(
      creditNotes.reduce((sum, cn) => sum + cn.totalAmount, 0)
    );

    const periodPendingDispatches = activePeriodDispatches.reduce(
      (sum, d) => sum + (d.balanceAmount || 0),
      0
    );

    // All-time exact financial accounting totals (Module 6)
    const allTimeTotalSiteDebit = round2(
      (site.openingBalance || 0) +
        (site.totalMaterialSupplied || 0) +
        (site.totalOtherCharges || 0) -
        (site.totalCreditNotes || 0)
    );
    const allTimeNetOutstanding = round2(
      allTimeTotalSiteDebit -
        (site.totalAllocatedPayments || 0) -
        (site.totalAdvanceBalance || 0)
    );
    const allTimePendingDispatches = round2(
      openDispatchesAll.reduce((sum, d) => sum + (d.balanceAmount || 0), 0)
    );

    // Overall total material quantity supplied (all time)
    const allTimeMaterialQty = round2(
      materialStocks.reduce((sum, ms) => sum + (ms.quantityDispatched || 0), 0)
    );

    const periodDates: Date[] = [];
    activePeriodDispatches.forEach((d) => periodDates.push(new Date(d.dispatchDate)));
    payments.forEach((p) => periodDates.push(new Date(p.date)));
    periodApprovedReturns.forEach((r) => periodDates.push(new Date(r.returnDate)));
    otherCharges.forEach((c) => periodDates.push(new Date(c.date)));

    const periodLastTxDate =
      periodDates.length > 0
        ? new Date(Math.max(...periodDates.map((d) => d.getTime())))
        : site.lastTransactionDate;

    return NextResponse.json({
      success: true,
      data: {
        site,
        accounting: {
          openingBalance: site.openingBalance,
          materialSales: site.totalMaterialSupplied,
          otherCharges: site.totalOtherCharges,
          creditNotes: site.totalCreditNotes,
          totalSiteDebit: allTimeTotalSiteDebit,
          paymentsReceived: site.totalPaymentsReceived,
          allocatedPayments: site.totalAllocatedPayments,
          advancePayments: site.totalAdvanceBalance,
          netOutstanding: allTimeNetOutstanding,
          materialReturnsValue: site.totalReturnsValue,
          pendingPaymentsAmount: allTimePendingDispatches,
          pendingDispatchCount: openDispatchesAll.length,
          totalDispatchesCount: site.dispatchCount,
          allTimeMaterialQty,
          lastTransactionDate: site.lastTransactionDate,
        },
        filteredKpis: {
          preset,
          totalMaterialSuppliedQty: periodMaterialQty,
          totalSalesValue: periodSalesValue,
          totalAmountReceived: periodAmountReceived,
          totalOutstanding: allTimeNetOutstanding,
          totalMaterialReturnsValue: periodMaterialReturnsValue,
          totalMaterialReturnsQty: periodMaterialReturnsQty,
          totalPendingPayments: dateRange ? round2(periodPendingDispatches) : allTimePendingDispatches,
          totalDispatchesCount: activePeriodDispatches.length,
          totalOtherCharges: periodOtherCharges,
          totalCreditNotes: periodCreditNotes,
          lastTransactionDate: periodLastTxDate,
        },
        openDispatches: openDispatchesAll,
        dispatches,
        payments,
        returns,
        creditNotes,
        otherCharges,
        transfersOut,
        transfersIn,
        materialStocks,
        ledgerEntries,
      },
    });
  } catch (error: any) {
    console.error("GET /api/sites/[id] error:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch site" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("sites", "edit");
    if (!authorized || !user) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions to edit site" }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.site.findUnique({
      where: { id },
      include: {
        _count: { select: { dispatches: true, payments: true, otherCharges: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    const body = await request.json();
    const {
      siteCode,
      siteName,
      customerId,
      address,
      city,
      state,
      stateCode,
      contactPerson,
      mobile,
      startDate,
      openingBalance,
      description,
      status,
      isArchived,
    } = body;

    const hasTransactions =
      existing._count.dispatches > 0 ||
      existing._count.payments > 0 ||
      existing._count.otherCharges > 0;

    if (customerId && customerId !== existing.customerId && hasTransactions) {
      return NextResponse.json(
        {
          error:
            "Cannot reassign Client/Party after dispatches, payments, or charges have been posted to this site.",
        },
        { status: 400 }
      );
    }

    if (
      openingBalance !== undefined &&
      round2(openingBalance) !== round2(existing.openingBalance) &&
      hasTransactions
    ) {
      return NextResponse.json(
        {
          error:
            "Cannot modify Site Opening Balance after financial transactions have been recorded.",
        },
        { status: 400 }
      );
    }

    let cleanCode = existing.siteCode;
    if (siteCode !== undefined && siteCode.trim()) {
      cleanCode = siteCode.trim().toUpperCase().replace(/\s+/g, "-");
      if (cleanCode !== existing.siteCode) {
        const dup = await prisma.site.findUnique({ where: { siteCode: cleanCode } });
        if (dup && dup.id !== id) {
          return NextResponse.json(
            { error: `Site Code "${cleanCode}" is already used by another site.` },
            { status: 409 }
          );
        }
      }
    }

    let cleanMobile = existing.mobile;
    if (mobile !== undefined) {
      let digits = String(mobile).trim().replace(/\D/g, "");
      if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
      if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
        return NextResponse.json({ error: "Invalid 10-digit Indian mobile number" }, { status: 400 });
      }
      cleanMobile = digits;
    }

    const validStatuses = ["ACTIVE", "COMPLETED", "ON_HOLD", "INACTIVE"];
    const nextStatus =
      status && validStatuses.includes(String(status).toUpperCase())
        ? String(status).toUpperCase()
        : existing.status;

    const nextOpening =
      openingBalance !== undefined && !hasTransactions ? round2(openingBalance) : existing.openingBalance;

    const updated = await prisma.$transaction(async (tx) => {
      const site = await tx.site.update({
        where: { id },
        data: {
          siteCode: cleanCode,
          siteName: siteName?.trim() || existing.siteName,
          customerId: customerId || existing.customerId,
          address: address !== undefined ? address?.trim() || null : existing.address,
          city: city !== undefined ? city?.trim() || null : existing.city,
          state: state !== undefined ? state?.trim() || "Maharashtra" : existing.state,
          stateCode: stateCode !== undefined ? stateCode?.trim() || "27" : existing.stateCode,
          contactPerson:
            contactPerson !== undefined ? contactPerson?.trim() || null : existing.contactPerson,
          mobile: cleanMobile,
          startDate: startDate ? new Date(startDate) : existing.startDate,
          openingBalance: nextOpening,
          outstandingBalance: !hasTransactions ? nextOpening : existing.outstandingBalance,
          description: description !== undefined ? description?.trim() || null : existing.description,
          status: nextStatus as any,
          isArchived: isArchived !== undefined ? Boolean(isArchived) : existing.isArchived,
          archivedAt:
            isArchived === true
              ? new Date()
              : isArchived === false
              ? null
              : existing.archivedAt,
        },
        include: { customer: true },
      });

      if (!hasTransactions && nextOpening !== existing.openingBalance) {
        await tx.siteLedgerEntry.deleteMany({
          where: { siteId: id, transactionType: "OPENING_BALANCE" },
        });
        if (nextOpening > 0) {
          await tx.siteLedgerEntry.create({
            data: {
              siteId: id,
              date: site.startDate,
              transactionType: "OPENING_BALANCE",
              referenceNo: site.siteNumber,
              debit: nextOpening,
              credit: 0,
              runningBalance: nextOpening,
              notes: `Site Opening Balance for ${site.siteName}`,
              createdById: user.id,
            },
          });
        }
      }

      return site;
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: isArchived !== undefined && isArchived !== existing.isArchived ? (isArchived ? "ARCHIVE" : "RESTORE") : "UPDATE",
      module: "SITE",
      recordId: updated.id,
      recordTitle: `${updated.siteNumber} (${updated.siteCode})`,
      details: {
        siteName: updated.siteName,
        status: updated.status,
        isArchived: updated.isArchived,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("PUT /api/sites/[id] error:", error);
    return NextResponse.json({ error: error.message || "Failed to update site" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("sites", "delete");
    if (!authorized || !user) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions to archive site" }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.site.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    // Soft delete / archive only - never hard delete financial history
    const archivedSite = await prisma.site.update({
      where: { id },
      data: {
        isArchived: true,
        archivedAt: new Date(),
        status: "INACTIVE",
      },
    });

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "ARCHIVE",
      module: "SITE",
      recordId: archivedSite.id,
      recordTitle: `${archivedSite.siteNumber} (${archivedSite.siteCode})`,
      details: `Soft archived site ${archivedSite.siteName}`,
    });

    return NextResponse.json({
      success: true,
      data: archivedSite,
      message: `Site ${archivedSite.siteName} archived safely.`,
    });
  } catch (error: any) {
    console.error("DELETE /api/sites/[id] error:", error);
    return NextResponse.json({ error: error.message || "Failed to archive site" }, { status: 500 });
  }
}
