import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkServerPermission } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { TX_OPTIONS } from "@/lib/sites";
import { recalculateSheetData } from "@/lib/measurement-sheet";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("measurement_sheets", "view");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const sheet = await prisma.measurementSheet.findUnique({
      where: { id },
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

    if (!sheet) {
      return NextResponse.json({ error: "Measurement sheet not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: sheet });
  } catch (error: any) {
    console.error("GET /api/measurement-sheets/[id] error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("measurement_sheets", "edit");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!authorized) {
      return NextResponse.json(
        { error: "Forbidden: Only Admin/authorized users can update measurement sheets" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.measurementSheet.findUnique({
      where: { id },
      select: { id: true, sheetNumber: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Measurement sheet not found" }, { status: 404 });
    }

    // Archive / Restore toggle
    if (typeof body.isArchived === "boolean" && !body.items) {
      const toggled = await prisma.measurementSheet.update({
        where: { id },
        data: { isArchived: body.isArchived },
      });
      await recordAudit({
        userId: user.id,
        userName: user.name,
        action: body.isArchived ? "ARCHIVE" : "RESTORE",
        module: "MEASUREMENT_SHEET",
        recordId: toggled.id,
        recordTitle: toggled.sheetNumber,
      });
      return NextResponse.json({ success: true, data: toggled });
    }

    const customerId = String(body.customerId || "").trim();
    if (!customerId) {
      return NextResponse.json({ error: "Client / Customer selection is required" }, { status: 400 });
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: "At least one work item row is required" }, { status: 400 });
    }

    const sheetNumber = String(body.sheetNumber || existing.sheetNumber).trim();
    if (sheetNumber !== existing.sheetNumber) {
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
    }

    const calc = recalculateSheetData({
      items: body.items,
      deductions: Array.isArray(body.deductions) ? body.deductions : [],
    });

    const sheetDate = body.sheetDate ? new Date(body.sheetDate) : new Date();
    if (isNaN(sheetDate.getTime())) {
      return NextResponse.json({ error: "Invalid sheet date" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Delete previous child items & deductions before clean re-create
      await tx.measurementSheetItem.deleteMany({ where: { sheetId: id } });
      await tx.measurementSheetDeduction.deleteMany({ where: { sheetId: id } });

      return tx.measurementSheet.update({
        where: { id },
        data: {
          sheetNumber,
          sheetDate,
          customerId,
          siteId: body.siteId ? String(body.siteId).trim() : null,
          companyTitle: String(body.companyTitle || "").trim(),
          companySubtitle: String(body.companySubtitle || "").trim(),
          sheetTitle: String(body.sheetTitle || "").trim() || "MEASUREMENT SHEET",
          totalAmount: calc.totalAmount,
          totalDeductions: calc.totalDeductions,
          restAmount: calc.restAmount,
          notes: body.notes ? String(body.notes).trim() : null,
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
      action: "UPDATE",
      module: "MEASUREMENT_SHEET",
      recordId: updated.id,
      recordTitle: `${updated.sheetNumber} - ${updated.customer?.name || ""}`,
      details: {
        totalAmount: updated.totalAmount,
        totalDeductions: updated.totalDeductions,
        restAmount: updated.restAmount,
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("PUT /api/measurement-sheets/[id] error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { authorized, user } = await checkServerPermission("measurement_sheets", "delete");
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    const existing = await prisma.measurementSheet.findUnique({
      where: { id },
      select: { id: true, sheetNumber: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Measurement sheet not found" }, { status: 404 });
    }

    if (permanent) {
      await prisma.measurementSheet.delete({ where: { id } });
      await recordAudit({
        userId: user.id,
        userName: user.name,
        action: "DELETE",
        module: "MEASUREMENT_SHEET",
        recordId: id,
        recordTitle: existing.sheetNumber,
      });
      return NextResponse.json({ success: true, deleted: true });
    }

    const archived = await prisma.measurementSheet.update({
      where: { id },
      data: { isArchived: true },
    });
    await recordAudit({
      userId: user.id,
      userName: user.name,
      action: "ARCHIVE",
      module: "MEASUREMENT_SHEET",
      recordId: id,
      recordTitle: existing.sheetNumber,
    });
    return NextResponse.json({ success: true, data: archived });
  } catch (error: any) {
    console.error("DELETE /api/measurement-sheets/[id] error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
