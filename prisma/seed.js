// Seed script for DEMO — Construction Management System
// Seeds realistic Indian construction & building material demo data.
// SAFETY: Always verify DATABASE_URL points to a dedicated DEMO database!

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting DEMO Construction Management Seeding ---');

  // 1. Company Profile
  const company = await prisma.company.upsert({
    where: { id: 'default-company' },
    update: {},
    create: {
      id: 'default-company',
      name: 'DEMO',
      legalName: 'DEMO Construction Management',
      gstin: '27AABCB0000B1Z5',
      pan: 'AABCB0000B',
      logoUrl: '/images/blank-logo.svg',
      email: 'contact@demo-erp.local',
      phone: '+91 90000 12345',
      altPhone: '+91 90000 67890',
      address: '100 Business Park, Ring Road Phase 2',
      city: 'Pune',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '411028',
      bankName: 'National Demo Bank',
      bankAccountNo: '50200000001234',
      bankIfsc: 'DEMO0001234',
      bankBranch: 'Central Business Branch',
      upiId: 'demoerp@demo',
      invoicePrefix: 'INV-26/',
      quotationPrefix: 'QTN-26/',
      purchasePrefix: 'PO-26/',
      paymentPrefix: 'REC-26/',
      invoiceTerms: `1. Goods once sold will not be accepted back after 7 days.
2. Interest @ 18% p.a. will be levied on overdue payments.
3. Quality disputes must be reported within 24 hours of delivery.
4. Subject to local jurisdiction only.`,
    },
  });
  console.log('✓ Company profile initialized:', company.legalName);

  // 2. Settings
  const defaultSettings = [
    { key: 'allow_negative_stock', value: 'false', category: 'INVENTORY', description: 'Allow billing when stock is zero' },
    { key: 'default_gst_rate', value: '18', category: 'TAX', description: 'Standard GST rate percentage' },
    { key: 'currency_symbol', value: '₹', category: 'GENERAL', description: 'Currency symbol' },
    { key: 'invoice_due_days', value: '15', category: 'SALES', description: 'Default invoice payment due days' },
    { key: 'enable_sms_alerts', value: 'false', category: 'NOTIFICATION', description: 'Send SMS on invoice generation' },
  ];
  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
  }

  // 3. Default Demo Users
  const adminHash = await bcrypt.hash('demo123', 10);
  const billingHash = await bcrypt.hash('billing123', 10);
  const storeHash = await bcrypt.hash('store123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'demo@demo-erp.local' },
    update: {},
    create: {
      name: 'Demo Admin',
      username: 'demo_admin',
      email: 'demo@demo-erp.local',
      passwordHash: adminHash,
      role: 'ADMIN',
      phone: '9000011111',
    },
  });

  await prisma.user.upsert({
    where: { email: 'billing@demo-erp.local' },
    update: {},
    create: {
      name: 'Demo Billing Desk',
      username: 'demo_billing',
      email: 'billing@demo-erp.local',
      passwordHash: billingHash,
      role: 'BILLING',
      phone: '9000022222',
    },
  });

  await prisma.user.upsert({
    where: { email: 'store@demo-erp.local' },
    update: {},
    create: {
      name: 'Demo Store Manager',
      username: 'demo_store',
      email: 'store@demo-erp.local',
      passwordHash: storeHash,
      role: 'STORE',
      phone: '9000033333',
    },
  });
  console.log('✓ Demo users seeded: Admin, Billing, Store');

  // 4. Units
  const unitsData = [
    { name: 'Pieces', code: 'PCS', isDefault: true },
    { name: 'Bags', code: 'BAG', isDefault: false },
    { name: 'Kilograms', code: 'KG', isDefault: false },
    { name: 'Metric Ton', code: 'TON', isDefault: false },
    { name: 'Meters', code: 'METER', isDefault: false },
    { name: 'Feet', code: 'FEET', isDefault: false },
    { name: 'Boxes', code: 'BOX', isDefault: false },
    { name: 'Litres', code: 'LITRE', isDefault: false },
    { name: 'Sets', code: 'SET', isDefault: false },
    { name: 'Dozens', code: 'DOZEN', isDefault: false },
  ];
  const unitsMap = {};
  for (const u of unitsData) {
    const unit = await prisma.unit.upsert({ where: { code: u.code }, update: {}, create: u });
    unitsMap[u.code] = unit.id;
  }

  // 5. Categories
  const categoriesData = [
    { name: 'Cement & Aggregates', description: 'PPC, OPC Cement, White Cement & Sand' },
    { name: 'Steel & TMT Rebars', description: 'TMT Bars, Binding Wire, Structural Steel' },
    { name: 'Plumbing & Pipes', description: 'CPVC, UPVC, PVC Pipes and Fittings' },
    { name: 'Electrical & Lighting', description: 'Wires, Switches, Conduit, MCB' },
    { name: 'Paints & Chemicals', description: 'Emulsions, Primers, Waterproofing' },
    { name: 'Hardware & Fasteners', description: 'Screws, Nails, Bolts, Hinges, Door locks' },
    { name: 'Power Tools & Safety', description: 'Drills, Cutters, Safety Helmets, Gloves' },
  ];
  const categoriesMap = {};
  for (const c of categoriesData) {
    const cat = await prisma.category.upsert({ where: { name: c.name }, update: {}, create: c });
    categoriesMap[c.name] = cat.id;
  }

  // 6. Brands
  const brandsData = [
    { name: 'UltraTech Cement' },
    { name: 'Tata Tiscon' },
    { name: 'Astral Pipes' },
    { name: 'Asian Paints' },
    { name: 'Finolex Cables' },
    { name: 'Godrej Locks' },
    { name: 'Bosch Power Tools' },
    { name: 'Dr. Fixit' },
  ];
  const brandsMap = {};
  for (const b of brandsData) {
    const brand = await prisma.brand.upsert({ where: { name: b.name }, update: {}, create: b });
    brandsMap[b.name] = brand.id;
  }

  // 7. Warehouses
  const mainGodown = await prisma.warehouse.upsert({
    where: { code: 'MAIN-01' },
    update: {},
    create: {
      name: 'Central Warehouse (Ring Road)',
      code: 'MAIN-01',
      address: 'Plot 100, Ring Road Industrial Area',
      isDefault: true,
    },
  });
  await prisma.warehouse.upsert({
    where: { code: 'DEPOT-02' },
    update: {},
    create: {
      name: 'City Depot & Retail Yard',
      code: 'DEPOT-02',
      address: 'Sector 12, Hardware Supply Zone',
      isDefault: false,
    },
  });

  // 8. Products
  const productsData = [
    { name: 'OPC 53 Grade Cement 50kg', sku: 'CEM-OPC-50', barcode: '890100010001', description: 'High-strength Ordinary Portland Cement 50kg bag', hsnCode: '2523', purchasePrice: 345, salePrice: 395, minSalePrice: 380, gstRate: 28, minStockLevel: 120, openingStock: 600, currentStock: 500, categoryId: categoriesMap['Cement & Aggregates'], brandId: brandsMap['UltraTech Cement'], unitId: unitsMap['BAG'] },
    { name: 'Fe-550D TMT Bar 12mm', sku: 'STEEL-TMT-12MM', barcode: '890100020002', description: 'Primary earthquake-resistant 12mm steel rebar', hsnCode: '7214', purchasePrice: 61, salePrice: 71, minSalePrice: 68, gstRate: 18, minStockLevel: 500, openingStock: 3000, currentStock: 2600, categoryId: categoriesMap['Steel & TMT Rebars'], brandId: brandsMap['Tata Tiscon'], unitId: unitsMap['KG'] },
    { name: 'Fe-550D TMT Bar 16mm', sku: 'STEEL-TMT-16MM', barcode: '890100020003', description: 'Fe-550D structural TMT rebar 16mm', hsnCode: '7214', purchasePrice: 60, salePrice: 70, minSalePrice: 67, gstRate: 18, minStockLevel: 400, openingStock: 2000, currentStock: 1800, categoryId: categoriesMap['Steel & TMT Rebars'], brandId: brandsMap['Tata Tiscon'], unitId: unitsMap['KG'] },
    { name: 'CPVC Pro Pipe 1" (3 Meter)', sku: 'PIPE-CPVC-1IN', barcode: '890100030001', description: 'SDR 11 hot & cold water plumbing pipe', hsnCode: '3917', purchasePrice: 280, salePrice: 360, minSalePrice: 335, gstRate: 18, minStockLevel: 50, openingStock: 160, currentStock: 140, categoryId: categoriesMap['Plumbing & Pipes'], brandId: brandsMap['Astral Pipes'], unitId: unitsMap['PCS'] },
    { name: 'Exterior Weatherproof Emulsion 20L', sku: 'PNT-EXT-20L', barcode: '890100040001', description: 'Premium acrylic exterior paint 20 Litre bucket', hsnCode: '3209', purchasePrice: 4100, salePrice: 5050, minSalePrice: 4800, gstRate: 28, minStockLevel: 15, openingStock: 28, currentStock: 12, categoryId: categoriesMap['Paints & Chemicals'], brandId: brandsMap['Asian Paints'], unitId: unitsMap['LITRE'] },
    { name: 'Waterproofing Compound LW+ 5L', sku: 'CHEM-WP-5L', barcode: '890100040002', description: 'Integral liquid waterproofing admixture', hsnCode: '3824', purchasePrice: 520, salePrice: 680, minSalePrice: 630, gstRate: 18, minStockLevel: 20, openingStock: 50, currentStock: 45, categoryId: categoriesMap['Paints & Chemicals'], brandId: brandsMap['Dr. Fixit'], unitId: unitsMap['LITRE'] },
    { name: 'FR Copper Wire 2.5 sq mm (90m)', sku: 'ELEC-WIRE-2.5', barcode: '890100050001', description: 'Flame retardant PVC insulated copper wire roll', hsnCode: '8544', purchasePrice: 2150, salePrice: 2650, minSalePrice: 2450, gstRate: 18, minStockLevel: 25, openingStock: 65, currentStock: 18, categoryId: categoriesMap['Electrical & Lighting'], brandId: brandsMap['Finolex Cables'], unitId: unitsMap['BOX'] },
    { name: 'Brass Padlock 7 Levers', sku: 'HRD-LOCK-7L', barcode: '890100060001', description: 'Heavy duty site security brass padlock', hsnCode: '8301', purchasePrice: 410, salePrice: 550, minSalePrice: 500, gstRate: 18, minStockLevel: 25, openingStock: 80, currentStock: 72, categoryId: categoriesMap['Hardware & Fasteners'], brandId: brandsMap['Godrej Locks'], unitId: unitsMap['PCS'] },
    { name: 'MS Binding Wire 18 Gauge', sku: 'HRD-BIND-18G', barcode: '890100070001', description: 'Annealed mild steel rebar tying wire', hsnCode: '7217', purchasePrice: 68, salePrice: 85, minSalePrice: 78, gstRate: 18, minStockLevel: 100, openingStock: 700, currentStock: 650, categoryId: categoriesMap['Hardware & Fasteners'], unitId: unitsMap['KG'] },
    { name: 'Angle Grinder 100mm (670W)', sku: 'TOOL-GRND-100', barcode: '890100080001', description: 'Compact industrial cutting & grinding tool', hsnCode: '8467', purchasePrice: 2300, salePrice: 2950, minSalePrice: 2750, gstRate: 18, minStockLevel: 6, openingStock: 15, currentStock: 4, categoryId: categoriesMap['Power Tools & Safety'], brandId: brandsMap['Bosch Power Tools'], unitId: unitsMap['PCS'] },
  ];
  for (const p of productsData) {
    const product = await prisma.product.upsert({ where: { sku: p.sku }, update: {}, create: p });
    await prisma.stock.upsert({
      where: { productId_warehouseId: { productId: product.id, warehouseId: mainGodown.id } },
      update: {},
      create: { productId: product.id, warehouseId: mainGodown.id, quantity: p.currentStock, minStock: p.minStockLevel },
    });
  }

  // 9. Customers
  const existingCustomerCount = await prisma.customer.count();
  if (existingCustomerCount === 0) {
    const abc = await prisma.customer.create({
      data: {
        name: 'ABC Infrastructure Pvt. Ltd.',
        contactPerson: 'Vikram Mehta',
        mobile: '9820010001',
        email: 'procurement@abcinfra.demo',
        address: 'Tower B, Horizon Business Park',
        city: 'Pune',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '411045',
        gstin: '27AABCA1234K1Z2',
        creditLimit: 1500000,
        openingBalance: 145000,
        currentBalance: 145000,
        totalSales: 145000,
      },
    });
    const sunrise = await prisma.customer.create({
      data: {
        name: 'Sunrise Developers',
        contactPerson: 'Anil Deshmukh',
        mobile: '9820010002',
        email: 'accounts@sunrisedevelopers.demo',
        address: 'Plot 24, Central Avenue, Baner',
        city: 'Pune',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '411045',
        gstin: '27AADCS5566M1Z8',
        creditLimit: 800000,
        openingBalance: 62000,
        currentBalance: 62000,
        totalSales: 62000,
      },
    });
    const greenValley = await prisma.customer.create({
      data: {
        name: 'Green Valley Residency LLP',
        contactPerson: 'Rohan Kulkarni',
        mobile: '9820010003',
        email: 'site@greenvalley.demo',
        address: 'Survey 44, Valley Link Road',
        city: 'Pune',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '411028',
        gstin: '27AAEFG9988N1Z4',
        creditLimit: 600000,
        openingBalance: 28000,
        currentBalance: 28000,
        totalSales: 28000,
      },
    });
    await prisma.customer.create({
      data: {
        name: 'Walk-in / Cash Counter',
        contactPerson: 'Counter Sales',
        mobile: '9999999999',
        city: 'Pune',
        state: 'Maharashtra',
        stateCode: '27',
      },
    });

    // Sites
    await prisma.site.createMany({
      data: [
        { siteNumber: 'SITE-001', siteCode: 'GVR-PH2', siteName: 'Green Valley Residency — Phase 2', customerId: greenValley.id, address: 'Plot 12-18, Valley Link Road', city: 'Pune', contactPerson: 'Rohan Kulkarni', mobile: '9820010003', status: 'ACTIVE', totalMaterialSupplied: 124500, totalPaymentsReceived: 75000, outstandingBalance: 49500, dispatchCount: 2, createdById: admin.id },
        { siteNumber: 'SITE-002', siteCode: 'SRT-COM', siteName: 'Sunrise Commercial Tower', customerId: sunrise.id, address: 'Central Avenue, Baner', city: 'Pune', contactPerson: 'Anil Deshmukh', mobile: '9820010002', status: 'ACTIVE', totalMaterialSupplied: 215000, totalPaymentsReceived: 150000, outstandingBalance: 65000, dispatchCount: 3, createdById: admin.id },
        { siteNumber: 'SITE-003', siteCode: 'ABC-HWY', siteName: 'ABC Highway Depot Yard', customerId: abc.id, address: 'NH-48 Corridor, Sector 5', city: 'Pune', contactPerson: 'Vikram Mehta', mobile: '9820010001', status: 'ACTIVE', totalMaterialSupplied: 380000, totalPaymentsReceived: 260000, outstandingBalance: 120000, dispatchCount: 4, createdById: admin.id },
      ],
    });
  }

  // 10. Suppliers
  const existingSupplierCount = await prisma.supplier.count();
  if (existingSupplierCount === 0) {
    await prisma.supplier.createMany({
      data: [
        { name: 'Apex Cement & Aggregates', contactPerson: 'Suresh Nair', mobile: '9890020001', email: 'sales@apexcement.demo', address: 'Godown Zone 4, Logistics Park', city: 'Pune', state: 'Maharashtra', stateCode: '27', pincode: '412207', gstin: '27AAHCA9014L1ZM', openingBalance: 92000, currentBalance: 92000, totalPurchase: 92000 },
        { name: 'National Steel Syndicate', contactPerson: 'Rajeev Verma', mobile: '9890020002', email: 'orders@nationalsteel.demo', address: 'Sector 8, Steel Market Yard', city: 'Pune', state: 'Maharashtra', stateCode: '27', pincode: '411002', gstin: '27AALPN7810J1ZP', openingBalance: 148000, currentBalance: 148000, totalPurchase: 148000 },
      ],
    });
  }

  // 11. Expense Categories
  for (const exp of [
    { name: 'Freight & Transportation', description: 'Truck & loading charges' },
    { name: 'Vehicle Fuel & Maintenance', description: 'Delivery diesel & service' },
    { name: 'Godown Rent & Utilities', description: 'Rent, electricity & water' },
    { name: 'Staff Salary & Wages', description: 'Daily labour & staff payroll' },
  ]) {
    await prisma.expenseCategory.upsert({ where: { name: exp.name }, update: {}, create: exp });
  }

  console.log('--- DEMO Construction Management Seeding Complete ---');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
