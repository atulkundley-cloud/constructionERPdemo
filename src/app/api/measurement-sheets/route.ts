import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { TX_OPTIONS } from "@/lib/sites";
import { recalculateSheetData } from "@/lib/measurement-sheet";

async function generateNextSheetNumber(prefix: string): Promise<string> {
  const existing = await prisma.measurementSheet.findMany({
    where: { sheetNumber: { startsWith: prefix } },
    select: { sheetNumber: true },
  });
  let maxNum = 0;
  for (const row of existing) {
    if (row.sheetNumber.startsWith(prefix)) {
      const parsed = parseInt(row.sheetNumber.slice(prefix.length), 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

export async function GET(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("measurement_sheets", "view");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Only Admin/authorized users can access measurement sheets" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const customerId = searchParams.get("customerId") || "";
    const archivedParam = searchParams.get("archived");
    const isArchived = archivedParam === "true";

    const where: Record<string, any> = {
      isArchived,
    };

    if (customerId && customerId !== "ALL") {
      where.customerId = customerId;
    }

    if (search) {
      where.OR = [
        { sheetNumber: { contains: search, mode: "insensitive" } },
        { sheetTitle: { contains: search, mode: "insensitive" } },
        { customer: { name: { contains: search, mode: "insensitive" } } },
        { site: { siteName: { contains: search, mode: "insensitive" } } },
        { site: { siteCode: { contains: search, mode: "insensitive" } } },
      ];
    }

    const sheets = await prisma.measurementSheet.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, mobile: true, address: true, city: true } },
        site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
        createdBy: { select: { id: true, name: true } },
        items: {
          orderBy: { sortOrder: "asc" },
          include: { rows: { orderBy: { sortOrder: "asc" } } },
        },
        deductions: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ sheetDate: "desc" }, { createdAt: "desc" }],
    });
    const company = await prisma.company.findFirst();

    const prefix = company?.measurementPrefix || "MS-26/";
    const nextSheetNumber = await generateNextSheetNumber(prefix);

    return NextResponse.json({
      success: true,
      data: sheets,
      meta: {
        nextSheetNumber,
        company,
      },
    });
  } catch (error: any) {
    console.error("GET /api/measurement-sheets error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { authorized, user } = await checkServerPermission("measurement_sheets", "create");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Only Admin/authorized users can create measurement sheets" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const customerId = String(body.customerId || "").trim();
    if (!customerId) {
      return NextResponse.json({ error: "Client / Customer selection is required" }, { status: 400 });
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "At least one work item row is required" }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, name: true },
    });
    if (!customer) {
      return NextResponse.json({ error: "Selected customer does not exist" }, { status: 404 });
    }
    const company = await prisma.company.findFirst();

    let siteId: string | null = body.siteId ? String(body.siteId).trim() : null;
    if (siteId) {
      const site = await prisma.site.findUnique({ where: { id: siteId }, select: { id: true, customerId: true } });
      if (!site) {
        return NextResponse.json({ error: "Selected site does not exist" }, { status: 404 });
      }
    } else {
      siteId = null;
    }

    const prefix = company?.measurementPrefix || "MS-26/";
    const requestedNumber = body.sheetNumber ? String(body.sheetNumber).trim() : "";
    const sheetNumber = requestedNumber || (await generateNextSheetNumber(prefix));

    const dup = await prisma.measurementSheet.findUnique({
      where: { sheetNumber },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { error: `Measurement sheet number "${sheetNumber}" already exists` },
        { status: 409 }
      );
    }

    const calc = recalculateSheetData({
      items: body.items,
      deductions: Array.isArray(body.deductions) ? body.deductions : [],
    });

    const sheetDate = body.sheetDate ? new Date(body.sheetDate) : new Date();
    if (isNaN(sheetDate.getTime())) {
      return NextResponse.json({ error: "Invalid sheet date" }, { status: 400 });
    }

    const created = await prisma.$transaction(async (tx) => {
      return tx.measurementSheet.create({
        data: {
          sheetNumber,
          sheetDate,
          customerId,
          siteId,
          companyTitle: String(body.companyTitle || "").trim(),
          companySubtitle: String(body.companySubtitle || "").trim(),
          sheetTitle: String(body.sheetTitle || "").trim() || "MEASUREMENT SHEET",
          totalAmount: calc.totalAmount,
          totalDeductions: calc.totalDeductions,
          restAmount: calc.restAmount,
          notes: body.notes ? String(body.notes).trim() : null,
          createdById: user.id,
          items: {
            create: calc.items.map((item) => ({
              sortOrder: item.sortOrder,
              serialNumber: item.serialNumber,
              title: item.title,
              mode: item.mode,
              totalLabel: item.totalLabel,
              unit: item.unit,
              rate: item.rate,
              netQty: item.netQty,
              amount: item.amount,
              addSpacerAfter: item.addSpacerAfter,
              rows: {
                create: item.rows.map((r) => ({
                  sortOrder: r.sortOrder,
                  operation: r.operation,
                  particular: r.particular,
                  length: r.length,
                  breadth: r.breadth,
                  number: r.number,
                  manualQty: r.manualQty,
                  qty: r.qty,
                  unit: r.unit,
                  rate: r.rate,
                  amount: r.amount,
                })),
              },
            })),
          },
          deductions: {
            create: calc.deductions.map((d) => ({
              sortOrder: d.sortOrder,
              label: d.label,
              operator: d.operator,
              amount: d.amount,
            })),
          },
        },
        include: {
          customer: { select: { id: true, name: true, mobile: true, address: true, city: true } },
          site: { select: { id: true, siteNumber: true, siteCode: true, siteName: true } },
          createdBy: { select: { id: true, name: true } },
          items: {
            orderBy: { sortOrder: "asc" },
            include: { rows: { orderBy: { sortOrder: "asc" } } },
          },
          deductions: { orderBy: { sortOrder: "asc" } },
        },
      });
    }, TX_OPTIONS);

    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "CREATE",
      module: "MEASUREMENT_SHEET",
      recordId: created.id,
      recordTitle: `${created.sheetNumber} - ${customer.name}`,
      details: {
        sheetNumber: created.sheetNumber,
        customerId,
        totalAmount: created.totalAmount,
        totalDeductions: created.totalDeductions,
        restAmount: created.restAmount,
      },
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/measurement-sheets error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
