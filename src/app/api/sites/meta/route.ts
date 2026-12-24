import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { generateUniqueSequence, TX_OPTIONS } from "@/lib/sites";

/**
 * Returns next auto-generated preview numbers and active company settings
 * for Site Management forms.
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [company, allowNegSetting, sites] = await Promise.all([
      prisma.company.findFirst(),
      prisma.setting.findUnique({ where: { key: "allow_negative_stock" } }),
      prisma.site.findMany({
        where: { isArchived: false },
        select: {
          id: true,
          siteNumber: true,
          siteCode: true,
          siteName: true,
          customerId: true,
          stateCode: true,
          state: true,
          status: true,
          outstandingBalance: true,
          customer: { select: { id: true, name: true, mobile: true, gstin: true } },
        },
        orderBy: { siteName: "asc" },
      }),
    ]);

    const previews = await prisma.$transaction(async (tx) => {
      const nextSiteNumber = await generateUniqueSequence(
        tx,
        "site",
        "siteNumber",
        company?.sitePrefix || "SITE-",
        4
      );
      const nextDispatchNumber = await generateUniqueSequence(
        tx,
        "siteDispatch",
        "dispatchNumber",
        company?.dispatchPrefix || "DSP-26/",
        4
      );
      const nextPaymentNumber = await generateUniqueSequence(
        tx,
        "payment",
        "paymentNumber",
        company?.paymentPrefix || "REC-26/",
        4
      );
      const nextReturnNumber = await generateUniqueSequence(
        tx,
        "siteMaterialReturn",
        "returnNumber",
        "RET-26/",
        4
      );
      const nextTransferNumber = await generateUniqueSequence(
        tx,
        "siteTransfer",
        "transferNumber",
        company?.transferPrefix || "TRF-26/",
        4
      );
      return {
        nextSiteNumber,
        nextDispatchNumber,
        nextPaymentNumber,
        nextReturnNumber,
        nextTransferNumber,
      };
    }, TX_OPTIONS);

    return NextResponse.json({
      success: true,
      data: {
        company,
        allowNegativeStock: allowNegSetting?.value === "true",
        previews,
        sites,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
