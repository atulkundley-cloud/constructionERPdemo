import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { DEFAULT_COMPANY_PROFILE, BRAND, isDemoModeEnabled, hasConfiguredDatabase } from "@/lib/brand";

export async function GET() {
  if (!hasConfiguredDatabase() && isDemoModeEnabled()) {
    return NextResponse.json({
      success: true,
      demoFallback: true,
      data: { id: "default-company", ...DEFAULT_COMPANY_PROFILE },
    });
  }
  try {
    const company =
      (await prisma.company.findFirst()) ||
      (await prisma.company.create({
        data: {
          id: "default-company",
          ...DEFAULT_COMPANY_PROFILE,
        },
      }));

    return NextResponse.json({ success: true, data: company });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();

    const existing = await prisma.company.findFirst();
    const id = existing?.id || "default-company";

    const updated = await prisma.company.upsert({
      where: { id },
      update: {
        name: body.name?.trim(),
        legalName: body.legalName?.trim() || null,
        gstin: body.gstin?.trim()?.toUpperCase() || null,
        pan: body.pan?.trim()?.toUpperCase() || null,
        email: body.email?.trim() || null,
        phone: body.phone?.trim() || null,
        altPhone: body.altPhone?.trim() || null,
        address: body.address?.trim() || null,
        city: body.city?.trim() || null,
        state: body.state?.trim() || null,
        stateCode: body.stateCode?.trim() || null,
        pincode: body.pincode?.trim() || null,
        logoUrl: body.logoUrl?.trim() || BRAND.logoUrl,
        bankName: body.bankName?.trim() || null,
        bankAccountNo: body.bankAccountNo?.trim() || null,
        bankIfsc: body.bankIfsc?.trim() || null,
        bankBranch: body.bankBranch?.trim() || null,
        upiId: body.upiId?.trim() || null,
        invoiceTerms: body.invoiceTerms || null,
        invoicePrefix: body.invoicePrefix || BRAND.prefixes.invoice,
        quotationPrefix: body.quotationPrefix || BRAND.prefixes.quotation,
        purchasePrefix: body.purchasePrefix || BRAND.prefixes.purchase,
        paymentPrefix: body.paymentPrefix || BRAND.prefixes.payment,
      },
      create: {
        id,
        name: body.name || BRAND.name,
        legalName: body.legalName || BRAND.legalName,
        gstin: body.gstin || BRAND.gstin,
        phone: body.phone || BRAND.phone,
        logoUrl: body.logoUrl || BRAND.logoUrl,
      },
    });

    await recordAudit({
      userId: user?.id,
      userName: user?.name,
      action: "UPDATE",
      module: "SETTINGS",
      recordId: updated.id,
      recordTitle: "Company Profile",
      details: "Updated company profile & invoice settings",
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
