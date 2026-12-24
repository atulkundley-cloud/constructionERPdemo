import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isDemoModeEnabled, hasConfiguredDatabase } from "@/lib/brand";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasConfiguredDatabase() && isDemoModeEnabled()) {
      const todayIso = new Date().toISOString();
      return NextResponse.json(
        {
          success: true,
          demoFallback: true,
          data: {
            role: user.role,
            kpis: {
              todaySales: 86812,
              todaySalesCount: 2,
              todayPurchase: 66240,
              todayPurchaseCount: 1,
              todayCollection: 40000,
              totalReceivable: 281812,
              totalPayable: 240000,
              currentStockValue: 642500,
              totalProductsCount: 10,
              lowStockCount: 3,
            },
            lowStockItems: [
              { id: "demo-p1", name: "Exterior Weatherproof Emulsion 20L", sku: "PNT-EXT-20L", currentStock: 12, minStockLevel: 15, purchasePrice: 4100, salePrice: 5050, unit: { code: "LITRE" } },
              { id: "demo-p2", name: "FR Copper Wire 2.5 sq mm (90m)", sku: "ELEC-WIRE-2.5", currentStock: 18, minStockLevel: 25, purchasePrice: 2150, salePrice: 2650, unit: { code: "BOX" } },
              { id: "demo-p3", name: "Angle Grinder 100mm (670W)", sku: "TOOL-GRND-100", currentStock: 4, minStockLevel: 6, purchasePrice: 2300, salePrice: 2950, unit: { code: "PCS" } },
            ],
            recentSales: [
              {
                id: "demo-s1",
                invoiceNumber: "INV-26/0001",
                date: todayIso,
                grandTotal: 86812,
                paidAmount: 40000,
                balanceAmount: 46812,
                status: "PARTIAL",
                paymentMode: "BANK_TRANSFER",
                customer: { name: "ABC Infrastructure Pvt. Ltd.", mobile: "9820010001" },
                items: [],
              },
              {
                id: "demo-s2",
                invoiceNumber: "INV-26/0002",
                date: todayIso,
                grandTotal: 42500,
                paidAmount: 42500,
                balanceAmount: 0,
                status: "PAID",
                paymentMode: "UPI",
                customer: { name: "Green Valley Residency LLP", mobile: "9820010003" },
                items: [],
              },
            ],
            recentPurchases: [
              {
                id: "demo-po1",
                purchaseNumber: "PO-26/0001",
                date: todayIso,
                grandTotal: 66240,
                paidAmount: 30000,
                balanceAmount: 36240,
                status: "PARTIAL",
                paymentMode: "NEFT_RTGS",
                supplier: { name: "Apex Cement & Aggregates", mobile: "9890020001" },
                items: [],
              },
            ],
          },
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
            Pragma: "no-cache",
            Expires: "0",
          },
        }
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const isStore = user.role === "STORE";
    const isBilling = user.role === "BILLING";
    const isAdmin = user.role === "ADMIN";

    // 1. Today's Sales (ADMIN & BILLING)
    let todaySalesGrandTotal = 0;
    let todaySalesCount = 0;
    if (isAdmin || isBilling) {
      const todaySalesAgg = await prisma.sale.aggregate({
        where: {
          date: { gte: today },
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        _sum: { grandTotal: true },
        _count: { id: true },
      });
      todaySalesGrandTotal = todaySalesAgg._sum.grandTotal || 0;
      todaySalesCount = todaySalesAgg._count.id || 0;
    }

    // 2. Today's Purchases (ADMIN & STORE)
    let todayPurchaseGrandTotal = 0;
    let todayPurchaseCount = 0;
    if (isAdmin || isStore) {
      const todayPurchaseAgg = await prisma.purchase.aggregate({
        where: {
          date: { gte: today },
          status: { notIn: ["CANCELLED", "VOID"] },
        },
        _sum: { grandTotal: true },
        _count: { id: true },
      });
      todayPurchaseGrandTotal = todayPurchaseAgg._sum.grandTotal || 0;
      todayPurchaseCount = todayPurchaseAgg._count.id || 0;
    }

    // 3. Today's Collection (ADMIN & BILLING)
    let todayCollectionAmount = 0;
    if (isAdmin || isBilling) {
      const todayCollectionAgg = await prisma.payment.aggregate({
        where: {
          date: { gte: today },
          type: "CUSTOMER",
        },
        _sum: { amount: true },
      });
      todayCollectionAmount = todayCollectionAgg._sum.amount || 0;
    }

    // 4. Total Receivables (ADMIN & BILLING)
    let totalReceivableBalance = 0;
    if (isAdmin || isBilling) {
      const customerBalanceAgg = await prisma.customer.aggregate({
        where: { isActive: true },
        _sum: { currentBalance: true },
        _count: { id: true },
      });
      totalReceivableBalance = customerBalanceAgg._sum.currentBalance || 0;
    }

    // 5. Total Payables (ADMIN only)
    let totalPayableBalance = 0;
    if (isAdmin) {
      const supplierBalanceAgg = await prisma.supplier.aggregate({
        where: { isActive: true },
        _sum: { currentBalance: true },
        _count: { id: true },
      });
      totalPayableBalance = supplierBalanceAgg._sum.currentBalance || 0;
    }

    // 6. Current Stock Value & Low Stock Items
    const products = await prisma.product.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        sku: true,
        currentStock: true,
        minStockLevel: true,
        purchasePrice: true,
        salePrice: true,
        unit: { select: { code: true } },
      },
    });

    let totalStockValue = 0;
    const lowStockItems = [];

    for (const p of products) {
      totalStockValue += p.currentStock * p.purchasePrice;
      if (p.currentStock <= p.minStockLevel) {
        lowStockItems.push(p);
      }
    }

    // 7. Recent Invoices (ADMIN & BILLING)
    let recentSales: any[] = [];
    if (isAdmin || isBilling) {
      recentSales = await prisma.sale.findMany({
        take: 6,
        orderBy: { date: "desc" },
        include: { customer: true },
      });
    }

    // 8. Recent Purchases (ADMIN & STORE)
    let recentPurchases: any[] = [];
    if (isAdmin || isStore) {
      recentPurchases = await prisma.purchase.findMany({
        take: 6,
        orderBy: { date: "desc" },
        include: { supplier: true },
      });
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          role: user.role,
          kpis: {
            todaySales: todaySalesGrandTotal,
            todaySalesCount: todaySalesCount,
            todayPurchase: todayPurchaseGrandTotal,
            todayPurchaseCount: todayPurchaseCount,
            todayCollection: todayCollectionAmount,
            totalReceivable: totalReceivableBalance,
            totalPayable: totalPayableBalance,
            currentStockValue: Math.round(totalStockValue),
            totalProductsCount: products.length,
            lowStockCount: lowStockItems.length,
          },
          lowStockItems: lowStockItems.slice(0, 6),
          recentSales,
          recentPurchases,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (error: any) {
    console.error("Dashboard API error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
