import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { generateUniqueSequence, round2, TX_OPTIONS } from "@/lib/sites";

export async function GET(request: Request) {
  try {
    const { authorized } = await checkServerPermission("sites", "view");
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions to view sites" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const status = searchParams.get("status");
    const customerId = searchParams.get("customerId");
    const archived = searchParams.get("archived") || "false";

    const where: any = {};

    if (archived === "false") {
      where.isArchived = false;
    } else if (archived === "true") {
      where.isArchived = true;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (customerId && customerId !== "ALL") {
      where.customerId = customerId;
    }

    if (search) {
      where.OR = [
        { siteNumber: { contains: search, mode: "insensitive" } },
        { siteCode: { contains: search, mode: "insensitive" } },
        { siteName: { contains: search, mode: "insensitive" } },
        { contactPerson: { contains: search, mode: "insensitive" } },
        { mobile: { contains: search, mode: "insensitive" } },
        { address: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const sites = await prisma.site.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            mobile: true,
            city: true,
            state: true,
            stateCode: true,
            gstin: true,
            currentBalance: true,
          },
        },
        _count: {
          select: {
            dispatches: true,
            payments: true,
            returns: true,
          },
        },
      },
      orderBy: [{ isArchived: "asc" }, { createdAt: "desc" }],
    });

    // Fetch pending dispatch dues per site accurately
    const openDispatches = await prisma.siteDispatch.groupBy({
      by: ["siteId"],
      where: {
        status: { not: "CANCELLED" },
        balanceAmount: { gt: 0 },
      },
      _sum: { balanceAmount: true },
      _count: { id: true },
    });

    const pendingMap = new Map(
      openDispatches.map((g) => [
        g.siteId,
        {
          pendingDispatchBalance: round2(g._sum.balanceAmount || 0),
          pendingDispatchCount: g._count.id || 0,
        },
      ])
    );

    const enriched = sites.map((s) => {
      const pending = pendingMap.get(s.id) || {
        pendingDispatchBalance: 0,
        pendingDispatchCount: 0,
      };
      const totalSiteDebit = round2(
        (s.openingBalance || 0) +
          (s.totalMaterialSupplied || 0) +
          (s.totalOtherCharges || 0) -
          (s.totalCreditNotes || 0)
      );
      return {
        ...s,
        totalSiteDebit,
        pendingDispatchBalance: pending.pendingDispatchBalance,
        pendingDispatchCount: pending.pendingDispatchCount,
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (error: any) {
    console.error("GET /api/sites error:", error);
    return NextResponse.json({ error: error.message || "Failed to fetch sites" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("sites", "create");
    if (!authorized || !user) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions to create sites" }, { status: 403 });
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
      openingBalance = 0,
      syncOpeningToCustomer = false,
      description,
      status = "ACTIVE",
    } = body;

    if (!siteName?.trim()) {
      return NextResponse.json({ error: "Site Name is required" }, { status: 400 });
    }
    if (!siteCode?.trim()) {
      return NextResponse.json({ error: "Unique Site Code is required" }, { status: 400 });
    }
    if (!customerId) {
      return NextResponse.json({ error: "Client / Party is required" }, { status: 400 });
    }

    let cleanMobile = String(mobile || "").trim().replace(/\D/g, "");
    if (cleanMobile.length === 12 && cleanMobile.startsWith("91")) {
      cleanMobile = cleanMobile.slice(2);
    }
    if (cleanMobile.length !== 10 || !/^[6-9]/.test(cleanMobile)) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit Indian mobile number" },
        { status: 400 }
      );
    }

    const cleanCode = siteCode.trim().toUpperCase().replace(/\s+/g, "-");
    const ob = round2(openingBalance);
    if (ob < 0) {
      return NextResponse.json({ error: "Opening balance cannot be negative" }, { status: 400 });
    }

    const validStatuses = ["ACTIVE", "COMPLETED", "ON_HOLD", "INACTIVE"];
    const normalizedStatus = validStatuses.includes(String(status).toUpperCase())
      ? String(status).toUpperCase()
      : "ACTIVE";

    const parsedStartDate = startDate ? new Date(startDate) : new Date();
    if (isNaN(parsedStartDate.getTime())) {
      return NextResponse.json({ error: "Invalid Site Start Date" }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return NextResponse.json({ error: "Selected Client / Party not found" }, { status: 404 });
    }

    const existingCode = await prisma.site.findUnique({ where: { siteCode: cleanCode } });
    if (existingCode) {
      return NextResponse.json(
        { error: `Site Code "${cleanCode}" is already assigned to "${existingCode.siteName}".` },
        { status: 409 }
      );
    }

    const company = await prisma.company.findFirst();
    const sitePrefix = company?.sitePrefix || "SITE-";

    const createdSite = await prisma.$transaction(async (tx) => {
      const siteNumber = await generateUniqueSequence(tx, "site", "siteNumber", sitePrefix, 4);

      const site = await tx.site.create({
        data: {
          siteNumber,
          siteCode: cleanCode,
          siteName: siteName.trim(),
          customerId: customer.id,
          address: address?.trim() || null,
          city: city?.trim() || customer.city || "Pune",
          state: state?.trim() || customer.state || "Maharashtra",
          stateCode: stateCode?.trim() || customer.stateCode || "27",
          contactPerson: contactPerson?.trim() || customer.contactPerson || null,
          mobile: cleanMobile,
          startDate: parsedStartDate,
          openingBalance: ob,
          outstandingBalance: ob,
          description: description?.trim() || null,
          status: normalizedStatus as any,
          lastTransactionDate: ob > 0 ? parsedStartDate : null,
          createdById: user.id,
        },
        include: {
          customer: true,
        },
      });

      if (ob > 0) {
        await tx.siteLedgerEntry.create({
          data: {
            siteId: site.id,
            date: parsedStartDate,
            transactionType: "OPENING_BALANCE",
            referenceNo: siteNumber,
            debit: ob,
            credit: 0,
            runningBalance: ob,
            notes: `Site Opening Balance for ${site.siteName}`,
            createdById: user.id,
          },
        });

        if (syncOpeningToCustomer) {
          const newCustBalance = round2(customer.currentBalance + ob);
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              totalSales: round2(customer.totalSales + ob),
              currentBalance: newCustBalance,
            },
          });

          await tx.ledgerEntry.create({
            data: {
              entityType: "CUSTOMER",
              customerId: customer.id,
              siteId: site.id,
              date: parsedStartDate,
              transactionType: "OPENING_BALANCE",
              referenceNo: siteNumber,
              debit: ob,
              credit: 0,
              runningBalance: newCustBalance,
              notes: `Site Opening Balance (${site.siteName} - ${site.siteCode})`,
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
      action: "CREATE",
      module: "SITE",
      recordId: createdSite.id,
      recordTitle: `${createdSite.siteNumber} (${createdSite.siteCode})`,
      details: {
        siteName: createdSite.siteName,
        customer: customer.name,
        openingBalance: ob,
        status: createdSite.status,
      },
    });

    return NextResponse.json({ success: true, data: createdSite }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/sites error:", error);
    return NextResponse.json({ error: error.message || "Failed to create site" }, { status: 500 });
  }
}
