import { prisma } from "./prisma";
import { BRAND, DEFAULT_COMPANY_PROFILE } from "./brand";
import bcrypt from "bcryptjs";

/**
 * Clears all demo transactional and master records in safe FK order
 * and re-populates the database with clean, realistic DEMO construction demo data.
 *
 * SAFETY: Call ONLY from explicit Demo Mode reset endpoint or CLI seed script
 * pointing at a dedicated demo database.
 */
export async function resetAndSeedDemoData() {
  // 1. Delete dependent records in strict foreign-key order
  await prisma.$transaction([
    prisma.measurementSheetDeduction.deleteMany(),
    prisma.measurementSheetRow.deleteMany(),
    prisma.measurementSheetItem.deleteMany(),
    prisma.measurementSheet.deleteMany(),
    prisma.siteLedgerEntry.deleteMany(),
    prisma.siteTransferItem.deleteMany(),
    prisma.siteTransfer.deleteMany(),
    prisma.siteCreditNote.deleteMany(),
    prisma.siteMaterialReturn.deleteMany(),
    prisma.siteOtherCharge.deleteMany(),
    prisma.sitePaymentAllocation.deleteMany(),
    prisma.siteDispatchItem.deleteMany(),
    prisma.siteDispatch.deleteMany(),
    prisma.siteMaterialStock.deleteMany(),
    prisma.site.deleteMany(),
    prisma.ledgerEntry.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.saleReturnItem.deleteMany(),
    prisma.saleReturn.deleteMany(),
    prisma.saleItem.deleteMany(),
    prisma.sale.deleteMany(),
    prisma.quotationItem.deleteMany(),
    prisma.quotation.deleteMany(),
    prisma.purchaseReturnItem.deleteMany(),
    prisma.purchaseReturn.deleteMany(),
    prisma.purchaseItem.deleteMany(),
    prisma.purchase.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.stock.deleteMany(),
    prisma.expense.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.product.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.warehouse.deleteMany(),
    prisma.category.deleteMany(),
    prisma.brand.deleteMany(),
    prisma.unit.deleteMany(),
    prisma.expenseCategory.deleteMany(),
  ]);

  // 2. Company Profile
  await prisma.company.upsert({
    where: { id: "default-company" },
    update: { ...DEFAULT_COMPANY_PROFILE },
    create: {
      id: "default-company",
      ...DEFAULT_COMPANY_PROFILE,
    },
  });

  // 3. Default Settings
  const defaultSettings = [
    { key: "allow_negative_stock", value: "false", category: "INVENTORY", description: "Allow billing when stock is zero" },
    { key: "default_gst_rate", value: "18", category: "TAX", description: "Standard GST rate percentage" },
    { key: "currency_symbol", value: "₹", category: "GENERAL", description: "Currency symbol" },
    { key: "invoice_due_days", value: "15", category: "SALES", description: "Default invoice payment due days" },
    { key: "enable_sms_alerts", value: "false", category: "NOTIFICATION", description: "Send SMS on invoice generation" },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
  }

  // 4. Demo Users (never overwrite unrelated non-demo accounts)
  const adminHash = await bcrypt.hash("demo123", 10);
  const billingHash = await bcrypt.hash("billing123", 10);
  const storeHash = await bcrypt.hash("store123", 10);

  const admin = await prisma.user.upsert({
    where: { email: BRAND.demo.adminEmail },
    update: { isActive: true, role: "ADMIN", name: "Demo Admin" },
    create: {
      name: "Demo Admin",
      username: "demo_admin",
      email: BRAND.demo.adminEmail,
      passwordHash: adminHash,
      role: "ADMIN",
      phone: "9000011111",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: BRAND.demo.billingEmail },
    update: { isActive: true, role: "BILLING", name: "Demo Billing Desk" },
    create: {
      name: "Demo Billing Desk",
      username: "demo_billing",
      email: BRAND.demo.billingEmail,
      passwordHash: billingHash,
      role: "BILLING",
      phone: "9000022222",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: BRAND.demo.storeEmail },
    update: { isActive: true, role: "STORE", name: "Demo Store Manager" },
    create: {
      name: "Demo Store Manager",
      username: "demo_store",
      email: BRAND.demo.storeEmail,
      passwordHash: storeHash,
      role: "STORE",
      phone: "9000033333",
      isActive: true,
    },
  });

  // 5. Units
  const unitsData = [
    { name: "Pieces", code: "PCS", isDefault: true },
    { name: "Bags", code: "BAG", isDefault: false },
    { name: "Kilograms", code: "KG", isDefault: false },
    { name: "Metric Ton", code: "TON", isDefault: false },
    { name: "Meters", code: "METER", isDefault: false },
    { name: "Feet", code: "FEET", isDefault: false },
    { name: "Boxes", code: "BOX", isDefault: false },
    { name: "Litres", code: "LITRE", isDefault: false },
    { name: "Sets", code: "SET", isDefault: false },
    { name: "Dozens", code: "DOZEN", isDefault: false },
  ];
  const unitsMap: Record<string, string> = {};
  for (const u of unitsData) {
    const unit = await prisma.unit.create({ data: u });
    unitsMap[u.code] = unit.id;
  }

  // 6. Categories
  const categoriesData = [
    { name: "Cement & Aggregates", description: "PPC, OPC Cement, White Cement & Sand" },
    { name: "Steel & TMT Rebars", description: "TMT Bars, Binding Wire, Structural Steel" },
    { name: "Plumbing & Pipes", description: "CPVC, UPVC, PVC Pipes and Fittings" },
    { name: "Electrical & Lighting", description: "Wires, Switches, Conduit, MCB" },
    { name: "Paints & Chemicals", description: "Emulsions, Primers, Waterproofing" },
    { name: "Hardware & Fasteners", description: "Screws, Nails, Bolts, Hinges, Door locks" },
    { name: "Power Tools & Safety", description: "Drills, Cutters, Safety Helmets, Gloves" },
  ];
  const categoriesMap: Record<string, string> = {};
  for (const c of categoriesData) {
    const cat = await prisma.category.create({ data: c });
    categoriesMap[c.name] = cat.id;
  }

  // 7. Brands
  const brandsData = [
    { name: "UltraTech Cement" },
    { name: "Tata Tiscon" },
    { name: "Astral Pipes" },
    { name: "Asian Paints" },
    { name: "Finolex Cables" },
    { name: "Godrej Locks" },
    { name: "Bosch Power Tools" },
    { name: "Dr. Fixit" },
  ];
  const brandsMap: Record<string, string> = {};
  for (const b of brandsData) {
    const brand = await prisma.brand.create({ data: b });
    brandsMap[b.name] = brand.id;
  }

  // 8. Warehouses / Godowns
  const mainGodown = await prisma.warehouse.create({
    data: {
      name: "Central Warehouse (Ring Road)",
      code: "MAIN-01",
      address: "Plot 100, Ring Road Industrial Area",
      isDefault: true,
    },
  });
  await prisma.warehouse.create({
    data: {
      name: "City Depot & Retail Yard",
      code: "DEPOT-02",
      address: "Sector 12, Hardware Supply Zone",
      isDefault: false,
    },
  });

  // 9. Products
  const productsData = [
    { name: "OPC 53 Grade Cement 50kg", sku: "CEM-OPC-50", barcode: "890100010001", description: "High-strength Ordinary Portland Cement 50kg bag", hsnCode: "2523", purchasePrice: 345, salePrice: 395, minSalePrice: 380, gstRate: 28, minStockLevel: 120, openingStock: 600, currentStock: 500, categoryId: categoriesMap["Cement & Aggregates"], brandId: brandsMap["UltraTech Cement"], unitId: unitsMap["BAG"] },
    { name: "Fe-550D TMT Bar 12mm", sku: "STEEL-TMT-12MM", barcode: "890100020002", description: "Primary earthquake-resistant 12mm steel rebar", hsnCode: "7214", purchasePrice: 61, salePrice: 71, minSalePrice: 68, gstRate: 18, minStockLevel: 500, openingStock: 3000, currentStock: 2600, categoryId: categoriesMap["Steel & TMT Rebars"], brandId: brandsMap["Tata Tiscon"], unitId: unitsMap["KG"] },
    { name: "Fe-550D TMT Bar 16mm", sku: "STEEL-TMT-16MM", barcode: "890100020003", description: "Fe-550D structural TMT rebar 16mm", hsnCode: "7214", purchasePrice: 60, salePrice: 70, minSalePrice: 67, gstRate: 18, minStockLevel: 400, openingStock: 2000, currentStock: 1800, categoryId: categoriesMap["Steel & TMT Rebars"], brandId: brandsMap["Tata Tiscon"], unitId: unitsMap["KG"] },
    { name: "CPVC Pro Pipe 1\" (3 Meter)", sku: "PIPE-CPVC-1IN", barcode: "890100030001", description: "SDR 11 hot & cold water plumbing pipe", hsnCode: "3917", purchasePrice: 280, salePrice: 360, minSalePrice: 335, gstRate: 18, minStockLevel: 50, openingStock: 160, currentStock: 140, categoryId: categoriesMap["Plumbing & Pipes"], brandId: brandsMap["Astral Pipes"], unitId: unitsMap["PCS"] },
    { name: "Exterior Weatherproof Emulsion 20L", sku: "PNT-EXT-20L", barcode: "890100040001", description: "Premium acrylic exterior paint 20 Litre bucket", hsnCode: "3209", purchasePrice: 4100, salePrice: 5050, minSalePrice: 4800, gstRate: 28, minStockLevel: 15, openingStock: 28, currentStock: 12, categoryId: categoriesMap["Paints & Chemicals"], brandId: brandsMap["Asian Paints"], unitId: unitsMap["LITRE"] },
    { name: "Waterproofing Compound LW+ 5L", sku: "CHEM-WP-5L", barcode: "890100040002", description: "Integral liquid waterproofing admixture", hsnCode: "3824", purchasePrice: 520, salePrice: 680, minSalePrice: 630, gstRate: 18, minStockLevel: 20, openingStock: 50, currentStock: 45, categoryId: categoriesMap["Paints & Chemicals"], brandId: brandsMap["Dr. Fixit"], unitId: unitsMap["LITRE"] },
    { name: "FR Copper Wire 2.5 sq mm (90m)", sku: "ELEC-WIRE-2.5", barcode: "890100050001", description: "Flame retardant PVC insulated copper wire roll", hsnCode: "8544", purchasePrice: 2150, salePrice: 2650, minSalePrice: 2450, gstRate: 18, minStockLevel: 25, openingStock: 65, currentStock: 18, categoryId: categoriesMap["Electrical & Lighting"], brandId: brandsMap["Finolex Cables"], unitId: unitsMap["BOX"] },
    { name: "Brass Padlock 7 Levers", sku: "HRD-LOCK-7L", barcode: "890100060001", description: "Heavy duty site security brass padlock", hsnCode: "8301", purchasePrice: 410, salePrice: 550, minSalePrice: 500, gstRate: 18, minStockLevel: 25, openingStock: 80, currentStock: 72, categoryId: categoriesMap["Hardware & Fasteners"], brandId: brandsMap["Godrej Locks"], unitId: unitsMap["PCS"] },
    { name: "MS Binding Wire 18 Gauge", sku: "HRD-BIND-18G", barcode: "890100070001", description: "Annealed mild steel rebar tying wire", hsnCode: "7217", purchasePrice: 68, salePrice: 85, minSalePrice: 78, gstRate: 18, minStockLevel: 100, openingStock: 700, currentStock: 650, categoryId: categoriesMap["Hardware & Fasteners"], unitId: unitsMap["KG"] },
    { name: "Angle Grinder 100mm (670W)", sku: "TOOL-GRND-100", barcode: "890100080001", description: "Compact industrial cutting & grinding tool", hsnCode: "8467", purchasePrice: 2300, salePrice: 2950, minSalePrice: 2750, gstRate: 18, minStockLevel: 6, openingStock: 15, currentStock: 4, categoryId: categoriesMap["Power Tools & Safety"], brandId: brandsMap["Bosch Power Tools"], unitId: unitsMap["PCS"] },
  ];

  const productMap: Record<string, any> = {};
  for (const p of productsData) {
    const product = await prisma.product.create({ data: p });
    productMap[p.sku] = product;
    await prisma.stock.create({
      data: {
        productId: product.id,
        warehouseId: mainGodown.id,
        quantity: p.currentStock,
        minStock: p.minStockLevel,
      },
    });
    await prisma.stockMovement.create({
      data: {
        productId: product.id,
        warehouseId: mainGodown.id,
        type: "OPENING",
        quantity: p.openingStock,
        balanceAfter: p.openingStock,
        reason: "Demo Opening Stock Initialization",
        createdById: admin.id,
      },
    });
  }

  // 10. Customers
  const abcInfra = await prisma.customer.create({
    data: {
      name: "ABC Infrastructure Pvt. Ltd.",
      contactPerson: "Vikram Mehta",
      mobile: "9820010001",
      whatsapp: "9820010001",
      email: "procurement@abcinfra.demo",
      address: "Tower B, Horizon Business Park",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "411045",
      gstin: "27AABCA1234K1Z2",
      pan: "AABCA1234K",
      creditLimit: 1500000,
      openingBalance: 145000,
      currentBalance: 145000,
      totalSales: 145000,
      totalPaid: 0,
      notes: "Enterprise civil infrastructure client - 30 day credit cycle",
    },
  });

  const sunriseDev = await prisma.customer.create({
    data: {
      name: "Sunrise Developers",
      contactPerson: "Anil Deshmukh",
      mobile: "9820010002",
      whatsapp: "9820010002",
      email: "accounts@sunrisedevelopers.demo",
      address: "Plot 24, Central Avenue, Baner",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "411045",
      gstin: "27AADCS5566M1Z8",
      creditLimit: 800000,
      openingBalance: 62000,
      currentBalance: 62000,
      totalSales: 62000,
      totalPaid: 0,
      notes: "Commercial & residential project developer",
    },
  });

  const greenValley = await prisma.customer.create({
    data: {
      name: "Green Valley Residency LLP",
      contactPerson: "Rohan Kulkarni",
      mobile: "9820010003",
      whatsapp: "9820010003",
      email: "site@greenvalley.demo",
      address: "Survey 44, Valley Link Road",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "411028",
      gstin: "27AAEFG9988N1Z4",
      creditLimit: 600000,
      openingBalance: 28000,
      currentBalance: 28000,
      totalSales: 28000,
      totalPaid: 0,
      notes: "Housing township Phase 2 supply account",
    },
  });

  await prisma.customer.create({
    data: {
      name: "Walk-in / Cash Counter",
      contactPerson: "Counter Sales",
      mobile: "9999999999",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      creditLimit: 0,
      openingBalance: 0,
      currentBalance: 0,
      notes: "Immediate cash/UPI counter billing",
    },
  });

  // 11. Suppliers
  const apexSupplier = await prisma.supplier.create({
    data: {
      name: "Apex Cement & Aggregates",
      contactPerson: "Suresh Nair",
      mobile: "9890020001",
      email: "sales@apexcement.demo",
      address: "Godown Zone 4, Logistics Park",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "412207",
      gstin: "27AAHCA9014L1ZM",
      openingBalance: 92000,
      currentBalance: 92000,
      totalPurchase: 92000,
      notes: "Primary cement & aggregates distributor",
    },
  });

  const steelSupplier = await prisma.supplier.create({
    data: {
      name: "National Steel Syndicate",
      contactPerson: "Rajeev Verma",
      mobile: "9890020002",
      email: "orders@nationalsteel.demo",
      address: "Sector 8, Steel Market Yard",
      city: "Pune",
      state: "Maharashtra",
      stateCode: "27",
      pincode: "411002",
      gstin: "27AALPN7810J1ZP",
      openingBalance: 148000,
      currentBalance: 148000,
      totalPurchase: 148000,
      notes: "Fe-550D TMT structural steel supplier",
    },
  });

  // 12. Expense Categories & Sample Expenses
  const expFreight = await prisma.expenseCategory.create({ data: { name: "Freight & Transportation", description: "Truck & loading charges" } });
  const expFuel = await prisma.expenseCategory.create({ data: { name: "Vehicle Fuel & Maintenance", description: "Delivery diesel & service" } });
  await prisma.expenseCategory.create({ data: { name: "Godown Rent & Utilities", description: "Rent, electricity & water" } });
  await prisma.expenseCategory.create({ data: { name: "Staff Salary & Wages", description: "Daily labour & staff payroll" } });

  await prisma.expense.createMany({
    data: [
      { expenseNumber: "EXP-26/0001", categoryId: expFreight.id, amount: 8500, paymentMode: "UPI", paidTo: "Metro Transport Co.", description: "Site delivery freight - Green Valley", createdById: admin.id },
      { expenseNumber: "EXP-26/0002", categoryId: expFuel.id, amount: 4200, paymentMode: "CASH", paidTo: "Highway Fuel Station", description: "Diesel refill for delivery truck", createdById: admin.id },
    ],
  });

  // 13. Sites
  const site1 = await prisma.site.create({
    data: {
      siteNumber: "SITE-001",
      siteCode: "GVR-PH2",
      siteName: "Green Valley Residency — Phase 2",
      customerId: greenValley.id,
      address: "Plot 12-18, Valley Link Road",
      city: "Pune",
      contactPerson: "Rohan Kulkarni",
      mobile: "9820010003",
      status: "ACTIVE",
      totalMaterialSupplied: 124500,
      totalPaymentsReceived: 75000,
      outstandingBalance: 49500,
      dispatchCount: 2,
      lastTransactionDate: new Date(),
      createdById: admin.id,
    },
  });

  await prisma.site.create({
    data: {
      siteNumber: "SITE-002",
      siteCode: "SRT-COM",
      siteName: "Sunrise Commercial Tower",
      customerId: sunriseDev.id,
      address: "Central Avenue, Baner",
      city: "Pune",
      contactPerson: "Anil Deshmukh",
      mobile: "9820010002",
      status: "ACTIVE",
      totalMaterialSupplied: 215000,
      totalPaymentsReceived: 150000,
      outstandingBalance: 65000,
      dispatchCount: 3,
      lastTransactionDate: new Date(),
      createdById: admin.id,
    },
  });

  await prisma.site.create({
    data: {
      siteNumber: "SITE-003",
      siteCode: "ABC-HWY",
      siteName: "ABC Highway Depot Yard",
      customerId: abcInfra.id,
      address: "NH-48 Corridor, Sector 5",
      city: "Pune",
      contactPerson: "Vikram Mehta",
      mobile: "9820010001",
      status: "ACTIVE",
      totalMaterialSupplied: 380000,
      totalPaymentsReceived: 260000,
      outstandingBalance: 120000,
      dispatchCount: 4,
      lastTransactionDate: new Date(),
      createdById: admin.id,
    },
  });

  // 14. Sample Sale & Purchase for live Dashboard KPIs
  const cement = productMap["CEM-OPC-50"];
  const steel = productMap["STEEL-TMT-12MM"];
  const saleSubtotal = 100 * cement.salePrice + 400 * steel.salePrice;
  const saleTax = 100 * cement.salePrice * 0.28 + 400 * steel.salePrice * 0.18;
  const saleGrandTotal = Math.round((saleSubtotal + saleTax) * 100) / 100;

  const sampleSale = await prisma.sale.create({
    data: {
      invoiceNumber: "INV-26/0001",
      customerId: abcInfra.id,
      date: new Date(),
      subtotal: saleSubtotal,
      taxableAmount: saleSubtotal,
      cgstAmount: saleTax / 2,
      sgstAmount: saleTax / 2,
      taxAmount: saleTax,
      grandTotal: saleGrandTotal,
      paidAmount: 40000,
      balanceAmount: saleGrandTotal - 40000,
      paymentMode: "BANK_TRANSFER",
      status: "PARTIAL",
      createdById: admin.id,
      items: {
        create: [
          {
            productId: cement.id,
            warehouseId: mainGodown.id,
            description: cement.name,
            hsnCode: cement.hsnCode,
            unit: "BAG",
            quantity: 100,
            rate: cement.salePrice,
            taxableAmount: 100 * cement.salePrice,
            gstRate: 28,
            cgstAmount: 100 * cement.salePrice * 0.14,
            sgstAmount: 100 * cement.salePrice * 0.14,
            totalAmount: 100 * cement.salePrice * 1.28,
          },
          {
            productId: steel.id,
            warehouseId: mainGodown.id,
            description: steel.name,
            hsnCode: steel.hsnCode,
            unit: "KG",
            quantity: 400,
            rate: steel.salePrice,
            taxableAmount: 400 * steel.salePrice,
            gstRate: 18,
            cgstAmount: 400 * steel.salePrice * 0.09,
            sgstAmount: 400 * steel.salePrice * 0.09,
            totalAmount: 400 * steel.salePrice * 1.18,
          },
        ],
      },
    },
  });

  await prisma.payment.create({
    data: {
      paymentNumber: "REC-26/0001",
      type: "CUSTOMER",
      customerId: abcInfra.id,
      saleId: sampleSale.id,
      date: new Date(),
      amount: 40000,
      paymentMode: "BANK_TRANSFER",
      referenceNo: "NEFT-DEMO-90124",
      notes: "Part payment against INV-26/0001",
      createdById: admin.id,
    },
  });

  const purSubtotal = 150 * cement.purchasePrice;
  const purTax = purSubtotal * 0.28;
  await prisma.purchase.create({
    data: {
      purchaseNumber: "PO-26/0001",
      supplierInvoiceNo: "APX-8841",
      supplierId: apexSupplier.id,
      date: new Date(),
      subtotal: purSubtotal,
      taxableAmount: purSubtotal,
      cgstAmount: purTax / 2,
      sgstAmount: purTax / 2,
      taxAmount: purTax,
      grandTotal: purSubtotal + purTax,
      paidAmount: 30000,
      balanceAmount: purSubtotal + purTax - 30000,
      paymentMode: "NEFT_RTGS",
      status: "PARTIAL",
      createdById: admin.id,
      items: {
        create: [
          {
            productId: cement.id,
            warehouseId: mainGodown.id,
            description: cement.name,
            hsnCode: cement.hsnCode,
            unit: "BAG",
            quantity: 150,
            rate: cement.purchasePrice,
            taxableAmount: purSubtotal,
            gstRate: 28,
            cgstAmount: purTax / 2,
            sgstAmount: purTax / 2,
            totalAmount: purSubtotal + purTax,
          },
        ],
      },
    },
  });

  // 15. Sample Quotation
  await prisma.quotation.create({
    data: {
      quotationNumber: "QTN-26/0001",
      customerId: sunriseDev.id,
      date: new Date(),
      status: "SENT",
      subtotal: 19750,
      taxableAmount: 19750,
      cgstAmount: 2765,
      sgstAmount: 2765,
      taxAmount: 5530,
      grandTotal: 25280,
      notes: "Estimate for Sunrise Tower slab casting",
      createdById: admin.id,
      items: {
        create: [
          {
            productId: cement.id,
            description: cement.name,
            hsnCode: cement.hsnCode,
            unit: "BAG",
            quantity: 50,
            rate: cement.salePrice,
            taxableAmount: 19750,
            gstRate: 28,
            cgstAmount: 2765,
            sgstAmount: 2765,
            totalAmount: 25280,
          },
        ],
      },
    },
  });

  // 16. Sample Measurement Sheet
  await prisma.measurementSheet.create({
    data: {
      sheetNumber: "MS-26/0001",
      sheetDate: new Date(),
      customerId: greenValley.id,
      siteId: site1.id,
      companyTitle: BRAND.name.toUpperCase(),
      companySubtitle: `${BRAND.address}, ${BRAND.city} - ${BRAND.phone}`,
      sheetTitle: "MEASUREMENT SHEET",
      totalAmount: 185000,
      totalDeductions: 25000,
      restAmount: 160000,
      notes: "Sample plaster & brickwork measurement sheet",
      createdById: admin.id,
      items: {
        create: [
          {
            sortOrder: 0,
            serialNumber: "1",
            title: "EXTERNAL PLASTER WORK",
            mode: "DIRECT",
            unit: "SQFT",
            rate: 37,
            netQty: 5000,
            amount: 185000,
            rows: {
              create: [
                { sortOrder: 0, operation: "ADD", particular: "East Elevation Wall", length: 100, breadth: 50, number: 1, qty: 5000, unit: "SQFT", rate: 37, amount: 185000 },
              ],
            },
          },
        ],
      },
      deductions: {
        create: [{ sortOrder: 0, label: "Advance Paid", operator: "-", amount: 25000 }],
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      userName: admin.name,
      action: "RESET",
      module: "SETTINGS",
      recordTitle: "Demo Reset",
      details: "Restored DEMO Construction Management demo dataset",
    },
  });

  return {
    customers: 4,
    suppliers: 2,
    products: productsData.length,
    sites: 3,
    invoices: 1,
    purchases: 1,
    quotations: 1,
  };
}
