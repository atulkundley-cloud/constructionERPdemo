const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

function approxEq(a, b, tol = 0.05) {
  return Math.abs(Number(a) - Number(b)) <= tol;
}

async function login(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: email, password }),
  });
  if (!res.ok) {
    throw new Error(`Login failed for ${email}: ${res.status} ${await res.text()}`);
  }
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error(`No session cookie returned for ${email}`);
  const cookiePair = setCookie.split(";")[0];
  return cookiePair;
}

async function api(path, { method = "GET", cookie, body } = {}) {
  const headers = {};
  if (cookie) headers["Cookie"] = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, json };
}

async function main() {
  console.log("=========================================================");
  console.log("DEMO ERP - SITE MANAGEMENT E2E TEST SUITE");
  console.log("=========================================================");

  let passed = 0;
  let failed = 0;

  function assert(cond, msg) {
    if (cond) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  }

  // Track created IDs for clean teardown
  let testCustomerId = null;
  let siteAId = null;
  let siteBId = null;
  let cementPreStock = null;
  let steelPreStock = null;
  let mainWhId = null;
  let depotWhId = null;
  let cementId = null;
  let steelId = null;
  let dispatch1Id = null;

  try {
    // 1. Login across all 3 roles
    console.log("\n--- 1. Auth & Existing ERP Smoke Checks ---");
    const adminCookie = await login("demo@demo-erp.local", "admin123");
    const billingCookie = await login("billing@demo-erp.local", "billing123");
    const storeCookie = await login("store@demo-erp.local", "store123");
    assert(Boolean(adminCookie && billingCookie && storeCookie), "Logged in as ADMIN, BILLING, STORE");

    const unauthSites = await api("/api/sites");
    assert(unauthSites.status === 403 || unauthSites.status === 401, "Unauthenticated access to /api/sites blocked");

    // Existing ERP endpoints intact
    const [dashR, custR, prodR, whR, salesR, payR] = await Promise.all([
      api("/api/reports/dashboard", { cookie: adminCookie }),
      api("/api/customers", { cookie: adminCookie }),
      api("/api/products", { cookie: adminCookie }),
      api("/api/inventory/godowns", { cookie: adminCookie }),
      api("/api/sales", { cookie: adminCookie }),
      api("/api/payments", { cookie: adminCookie }),
    ]);
    assert(
      dashR.ok && custR.ok && prodR.ok && whR.ok && salesR.ok && payR.ok,
      "All existing ERP endpoints (dashboard, customers, products, godowns, sales, payments) remain intact"
    );

    const mainWh = whR.json.data.find((w) => w.code === "MAIN-01") || whR.json.data[0];
    const depotWh = whR.json.data.find((w) => w.code === "DEPOT-02");
    mainWhId = mainWh.id;
    depotWhId = depotWh?.id;

    const cement = prodR.json.data.find((p) => p.sku === "CEM-UT-50");
    const steel = prodR.json.data.find((p) => p.sku === "STEEL-TT-12MM");
    cementId = cement.id;
    steelId = steel.id;
    cementPreStock = {
      total: cement.currentStock,
      wh: cement.stocks.find((s) => s.warehouseId === mainWhId)?.quantity || 0,
    };
    steelPreStock = {
      total: steel.currentStock,
      wh: steel.stocks.find((s) => s.warehouseId === mainWhId)?.quantity || 0,
    };
    console.log(
      `Snapshot pre-test stock -> Cement MAIN-01: ${cementPreStock.wh}, Steel MAIN-01: ${steelPreStock.wh}`
    );

    // 2. Create isolated test customer + Site creation & editing
    console.log("\n--- 2. Site Creation, Editing & Validation ---");
    const uniqueSuffix = Date.now().toString().slice(-6);
    const testMobile = `98${uniqueSuffix}12`.slice(0, 10);
    const custCreate = await api("/api/customers", {
      method: "POST",
      cookie: adminCookie,
      body: {
        name: `E2E Infra Builders ${uniqueSuffix}`,
        contactPerson: "E2E Director",
        mobile: testMobile,
        city: "Pune",
        state: "Maharashtra",
        stateCode: "27",
        openingBalance: 0,
      },
    });
    assert(custCreate.status === 201, `Created isolated test customer (${custCreate.json?.data?.id})`);
    testCustomerId = custCreate.json.data.id;

    const siteACode = `E2E-A-${uniqueSuffix}`;
    const siteBCode = `E2E-B-${uniqueSuffix}`;

    // STORE role cannot create a site
    const storeCreateSite = await api("/api/sites", {
      method: "POST",
      cookie: storeCookie,
      body: {
        siteCode: `DENIED-${uniqueSuffix}`,
        siteName: "Should Fail",
        customerId: testCustomerId,
        mobile: testMobile,
      },
    });
    assert(storeCreateSite.status === 403, "STORE user blocked from creating sites (RBAC enforced)");

    const createSiteA = await api("/api/sites", {
      method: "POST",
      cookie: billingCookie,
      body: {
        siteCode: siteACode,
        siteName: "E2E Baner Commercial Site A",
        customerId: testCustomerId,
        address: "Baner Road, Pune",
        contactPerson: "Site Eng A",
        mobile: testMobile,
        openingBalance: 10000,
        status: "ACTIVE",
        description: "Primary test construction site",
      },
    });
    assert(createSiteA.status === 201 && createSiteA.json.data.siteNumber, `BILLING user created Site A (${createSiteA.json?.data?.siteNumber})`);
    siteAId = createSiteA.json.data.id;

    // Duplicate siteCode rejected
    const dupSite = await api("/api/sites", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteCode: siteACode,
        siteName: "Duplicate Code Site",
        customerId: testCustomerId,
        mobile: testMobile,
      },
    });
    assert(dupSite.status === 409, "Duplicate Site Code rejected with 409 Conflict");

    // Edit Site A
    const editSiteA = await api(`/api/sites/${siteAId}`, {
      method: "PUT",
      cookie: adminCookie,
      body: {
        siteName: "E2E Baner Commercial Site A (Edited)",
        status: "ACTIVE",
        contactPerson: "Senior Eng A",
      },
    });
    assert(
      editSiteA.ok && editSiteA.json.data.siteName.includes("(Edited)"),
      "Site editing updates name & metadata cleanly"
    );

    const createSiteB = await api("/api/sites", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteCode: siteBCode,
        siteName: "E2E Wakad Residential Site B",
        customerId: testCustomerId,
        mobile: testMobile,
        openingBalance: 0,
        status: "ACTIVE",
      },
    });
    assert(createSiteB.status === 201, "Created Site B for transfer & multi-site client summary");
    siteBId = createSiteB.json.data.id;

    // 3. Material Dispatch & Stock Deduction
    console.log("\n--- 3. Material Dispatch, Stock Deduction & Immutability ---");
    if (depotWhId) {
      const negWhTest = await api("/api/sites/dispatches", {
        method: "POST",
        cookie: adminCookie,
        body: {
          siteId: siteAId,
          warehouseId: depotWhId,
          items: [{ productId: cementId, warehouseId: depotWhId, quantity: 5, rate: 390, gstRate: 28 }],
        },
      });
      assert(negWhTest.status === 400, "Negative inventory blocked on zero-stock warehouse DEPOT-02");
    }

    const overStockTest = await api("/api/sites/dispatches", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteId: siteAId,
        warehouseId: mainWhId,
        items: [
          {
            productId: cementId,
            warehouseId: mainWhId,
            quantity: cementPreStock.wh + 999,
            rate: 390,
            gstRate: 28,
          },
        ],
      },
    });
    assert(overStockTest.status === 400, "Dispatch exceeding available stock blocked");

    const challanNo = `E2E-CH-${uniqueSuffix}`;
    const dispatchRes = await api("/api/sites/dispatches", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteId: siteAId,
        warehouseId: mainWhId,
        challanNumber: challanNo,
        vehicleNumber: "MH-12-E2-0001",
        driverName: "Raju Driver",
        remarks: "E2E test dispatch",
        items: [
          { productId: cementId, warehouseId: mainWhId, quantity: 10, rate: 390, discountPercent: 0, gstRate: 28 },
          { productId: steelId, warehouseId: mainWhId, quantity: 50, rate: 72, discountPercent: 0, gstRate: 18 },
        ],
      },
    });
    assert(dispatchRes.status === 201, `Material Dispatch created (${dispatchRes.json?.data?.dispatchNumber})`);
    dispatch1Id = dispatchRes.json.data.id;
    const expectedDispatchTotal = dispatchRes.json.data.grandTotal;
    // 10 * 390 * 1.28 = 4992; 50 * 72 * 1.18 = 4248; Total = 9240
    assert(approxEq(expectedDispatchTotal, 9240), `Dispatch GST total calculated accurately: ₹${expectedDispatchTotal} == ₹9240`);

    // Duplicate challan blocked
    const dupChallan = await api("/api/sites/dispatches", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteId: siteAId,
        warehouseId: mainWhId,
        challanNumber: challanNo,
        items: [{ productId: cementId, warehouseId: mainWhId, quantity: 1, rate: 390, gstRate: 28 }],
      },
    });
    assert(dupChallan.status === 409, "Duplicate challan number blocked (409)");

    // Verify stock deducted in DB
    const prodAfterDispatch = await api("/api/products", { cookie: adminCookie });
    const cementAfter = prodAfterDispatch.json.data.find((p) => p.id === cementId);
    const steelAfter = prodAfterDispatch.json.data.find((p) => p.id === steelId);
    const cementWhAfter = cementAfter.stocks.find((s) => s.warehouseId === mainWhId)?.quantity;
    const steelWhAfter = steelAfter.stocks.find((s) => s.warehouseId === mainWhId)?.quantity;
    assert(
      approxEq(cementAfter.currentStock, cementPreStock.total - 10) &&
        approxEq(cementWhAfter, cementPreStock.wh - 10),
      `Cement stock deducted accurately (Product: ${cementAfter.currentStock}, MAIN-01: ${cementWhAfter})`
    );
    assert(
      approxEq(steelAfter.currentStock, steelPreStock.total - 50) &&
        approxEq(steelWhAfter, steelPreStock.wh - 50),
      `Steel stock deducted accurately (Product: ${steelAfter.currentStock}, MAIN-01: ${steelWhAfter})`
    );

    // Finalized dispatch edit/delete blocked
    const editDisp = await api(`/api/sites/dispatches/${dispatch1Id}`, {
      method: "PUT",
      cookie: adminCookie,
      body: { remarks: "tamper" },
    });
    const delDisp = await api(`/api/sites/dispatches/${dispatch1Id}`, {
      method: "DELETE",
      cookie: adminCookie,
    });
    assert(editDisp.status === 403 && delDisp.status === 403, "Finalized dispatch modification & deletion blocked (403)");

    // 4. Other Charges + Partial Payment + Advance Payment + Allocation + No Double Counting
    console.log("\n--- 4. Payments, Allocations, Other Charges & Accounting Integrity ---");
    const chargeRes = await api("/api/sites/other-charges", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteId: siteAId,
        category: "Crane / JCB Unloading",
        description: "Crane unloading test",
        amount: 2000,
        gstRate: 18,
      },
    });
    assert(chargeRes.status === 201 && approxEq(chargeRes.json.data.totalAmount, 2360), "Added Site Other Charge with GST (₹2360)");

    // STORE role blocked from payment collection
    const storePay = await api("/api/sites/payments", {
      method: "POST",
      cookie: storeCookie,
      body: { siteId: siteAId, amount: 1000, paymentMode: "CASH" },
    });
    assert(storePay.status === 403, "STORE user blocked from recording site payments (RBAC enforced)");

    const utr1 = `E2E-UTR-${uniqueSuffix}`;
    const pay1 = await api("/api/sites/payments", {
      method: "POST",
      cookie: billingCookie,
      body: {
        siteId: siteAId,
        amount: 5000,
        paymentMode: "UPI",
        referenceNo: utr1,
        allocations: [{ dispatchId: dispatch1Id, amount: 5000 }],
      },
    });
    assert(pay1.status === 201, `Recorded partial payment ₹5000 allocated to Dispatch (${pay1.json?.data?.paymentNumber})`);

    // Duplicate UTR rejected
    const dupUtr = await api("/api/sites/payments", {
      method: "POST",
      cookie: billingCookie,
      body: {
        siteId: siteAId,
        amount: 1000,
        paymentMode: "UPI",
        referenceNo: utr1,
      },
    });
    assert(dupUtr.status === 409, "Duplicate payment reference/UTR rejected (409)");

    // Advance payment
    const pay2 = await api("/api/sites/payments", {
      method: "POST",
      cookie: adminCookie,
      body: {
        siteId: siteAId,
        amount: 3000,
        paymentMode: "BANK_TRANSFER",
        referenceNo: `E2E-BANK-${uniqueSuffix}`,
        isAdvance: true,
        notes: "Advance deposit",
      },
    });
    assert(
      pay2.status === 201 && approxEq(pay2.json.data.unallocatedAmount, 3000),
      "Recorded ₹3000 Advance Payment on site"
    );

    // Allocate ₹2000 of advance to Dispatch 1
    const allocAdv = await api("/api/sites/payments/allocate", {
      method: "POST",
      cookie: adminCookie,
      body: {
        paymentId: pay2.json.data.id,
        allocations: [{ dispatchId: dispatch1Id, amount: 2000 }],
      },
    });
    assert(
      allocAdv.ok && approxEq(allocAdv.json.data.unallocatedAmount, 1000),
      "Allocated ₹2000 from existing Advance Payment to Dispatch 1 without duplicating cash"
    );

    // Verify customer balance (no double counting!)
    const custAfterPay = await api("/api/customers", { cookie: adminCookie });
    const testCustRow = custAfterPay.json.data.find((c) => c.id === testCustomerId);
    // Customer had 0 OB + 9240 dispatch + 2360 other charge - 5000 pay1 - 3000 pay2 = 3600
    assert(
      approxEq(testCustRow.currentBalance, 3600) && approxEq(testCustRow.totalPaid, 8000),
      `Customer balance verified without double-posting: ₹${testCustRow.currentBalance} (Expected ₹3600), Paid: ₹${testCustRow.totalPaid}`
    );

    // 5. Material Return & Approval + Site Transfer
    console.log("\n--- 5. Material Returns (Credit Notes) & Site Transfers ---");
    const dispDetail = await api(`/api/sites/dispatches/${dispatch1Id}`, { cookie: adminCookie });
    const cementItem = dispDetail.json.data.items.find((i) => i.productId === cementId);

    const retCreate = await api("/api/sites/returns", {
      method: "POST",
      cookie: billingCookie,
      body: {
        siteId: siteAId,
        dispatchId: dispatch1Id,
        dispatchItemId: cementItem.id,
        returnQuantity: 4,
        reason: "Surplus cement bags",
        condition: "GOOD",
        autoApprove: false,
      },
    });
    assert(retCreate.status === 201 && retCreate.json.data.status === "PENDING", "Created PENDING Material Return (4 bags cement)");
    const returnId = retCreate.json.data.id;

    // BILLING cannot approve return
    const billingApprove = await api(`/api/sites/returns/${returnId}`, {
      method: "PATCH",
      cookie: billingCookie,
      body: { action: "APPROVE" },
    });
    assert(billingApprove.status === 403, "BILLING user blocked from approving Material Return (403)");

    // STORE approves return -> stock +4, Credit Note = 4 * 390 * 1.28 = 1996.80
    const storeApprove = await api(`/api/sites/returns/${returnId}`, {
      method: "PATCH",
      cookie: storeCookie,
      body: { action: "APPROVE", approvedByName: "Store Manager" },
    });
    assert(
      storeApprove.ok &&
        storeApprove.json.data.status === "APPROVED" &&
        Boolean(storeApprove.json.data.creditNote?.creditNoteNumber),
      `STORE approved return; Credit Note issued (${storeApprove.json?.data?.creditNote?.creditNoteNumber}) for ₹${storeApprove.json?.data?.totalAmount}`
    );

    // Verify stock restored (+4)
    const prodAfterRet = await api("/api/products", { cookie: adminCookie });
    const cementAfterRet = prodAfterRet.json.data.find((p) => p.id === cementId);
    assert(
      approxEq(cementAfterRet.currentStock, cementPreStock.total - 6),
      `Warehouse stock replenished on return approval: ${cementAfterRet.currentStock} (Expected ${cementPreStock.total - 6})`
    );

    // Verify Module 6 Site Accounting Formula
    const siteADetail = await api(`/api/sites/${siteAId}?preset=all`, { cookie: adminCookie });
    const acct = siteADetail.json.data.accounting;
    // Opening: 10000, MaterialSales: 9240, OtherCharges: 2360, CreditNotes: 1996.80
    // Total Site Debit = 10000 + 9240 + 2360 - 1996.80 = 19603.20
    // Allocated Paid = 5000 + 2000 = 7000, Advance = 1000
    // Net Outstanding = 19603.20 - 7000 - 1000 = 11603.20
    assert(
      approxEq(acct.totalSiteDebit, 19603.2) && approxEq(acct.netOutstanding, 11603.2),
      `Site A Accounting verified: Total Debit=₹${acct.totalSiteDebit}, Net Outstanding=₹${acct.netOutstanding}`
    );

    // Site Transfer: Site A -> Site B (2 bags Cement, 20 kg Steel)
    const transferRes = await api("/api/sites/transfers", {
      method: "POST",
      cookie: storeCookie,
      body: {
        fromSiteId: siteAId,
        toSiteId: siteBId,
        challanNumber: `TRF-CH-${uniqueSuffix}`,
        vehicleNumber: "MH-12-TR-8888",
        items: [
          { productId: cementId, dispatchedQty: 2 },
          { productId: steelId, dispatchedQty: 20 },
        ],
      },
    });
    assert(transferRes.status === 201 && transferRes.json.data.status === "IN_TRANSIT", `Site Transfer created (${transferRes.json?.data?.transferNumber})`);

    const receiveRes = await api(`/api/sites/transfers/${transferRes.json.data.id}`, {
      method: "PATCH",
      cookie: storeCookie,
      body: { action: "RECEIVE", receivedByName: "Site B Eng" },
    });
    assert(receiveRes.ok && receiveRes.json.data.status === "RECEIVED", "Site Transfer marked RECEIVED at Site B");

    const siteBDetail = await api(`/api/sites/${siteBId}`, { cookie: adminCookie });
    const siteBCement = siteBDetail.json.data.materialStocks.find((m) => m.productId === cementId);
    assert(
      approxEq(siteBDetail.json.data.accounting.materialSales, 0) &&
        approxEq(siteBCement?.netQuantity, 2),
      "Internal Site Transfer updated Site B physical stock (2 bags) and was NOT counted as a sale (Sales=₹0)"
    );

    // 6. Site Material Ledger & Consolidated 8 Reports
    console.log("\n--- 6. Site Material Ledger & Consolidated Reports ---");
    const ledgerRes = await api(`/api/sites/ledger?siteId=${siteAId}`, { cookie: adminCookie });
    assert(
      ledgerRes.ok && ledgerRes.json.data.length >= 4,
      `Site Material Ledger returned ${ledgerRes.json.data.length} itemized rows (Dispatch, Return, Transfer Out)`
    );

    const repAdmin = await api(`/api/sites/reports?customerId=${testCustomerId}`, { cookie: adminCookie });
    const repStore = await api(`/api/sites/reports?customerId=${testCustomerId}`, { cookie: storeCookie });
    assert(
      repAdmin.ok &&
        repAdmin.json.data.canViewProfit === true &&
        repAdmin.json.data.clientSummaryReport.length === 1 &&
        repAdmin.json.data.clientSummaryReport[0].totalSites === 2,
      "Consolidated Reports & Client-wise All Sites Summary (2 sites) verified for ADMIN"
    );
    assert(
      repStore.ok && repStore.json.data.canViewProfit === false && repStore.json.data.profitabilityReport.length === 0,
      "Site Profitability Report restricted from non-ADMIN STORE user"
    );

    // 7. Archive site
    const archRes = await api(`/api/sites/${siteBId}`, { method: "DELETE", cookie: adminCookie });
    assert(archRes.ok && archRes.json.data.isArchived === true, "Soft archive of Site B works cleanly");

    console.log("\n=========================================================");
    console.log(`E2E TEST RESULT: ${passed} Passed, ${failed} Failed`);
    console.log("=========================================================");

    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    // Clean up all synthetic E2E test records and restore exact original stock levels
    if (testCustomerId) {
      console.log("\n--- Cleaning up synthetic E2E test data & restoring stock snapshot ---");
      await prisma.$transaction(async (tx) => {
        const siteIds = [siteAId, siteBId].filter(Boolean);
        await tx.siteLedgerEntry.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.sitePaymentAllocation.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.siteCreditNote.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.siteMaterialReturn.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.siteOtherCharge.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.siteTransfer.deleteMany({
          where: { OR: [{ fromSiteId: { in: siteIds } }, { toSiteId: { in: siteIds } }] },
        });
        await tx.siteMaterialStock.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.ledgerEntry.deleteMany({ where: { customerId: testCustomerId } });
        await tx.payment.deleteMany({ where: { customerId: testCustomerId } });
        await tx.siteDispatch.deleteMany({ where: { siteId: { in: siteIds } } });
        await tx.site.deleteMany({ where: { id: { in: siteIds } } });
        await tx.customer.delete({ where: { id: testCustomerId } });
        await tx.stockMovement.deleteMany({
          where: { reason: { contains: "E2E" } },
        });
        await tx.auditLog.deleteMany({
          where: { recordId: { in: [testCustomerId, ...siteIds, dispatch1Id].filter(Boolean) } },
        });

        if (cementId && cementPreStock) {
          await tx.product.update({ where: { id: cementId }, data: { currentStock: cementPreStock.total } });
          await tx.stock.update({
            where: { productId_warehouseId: { productId: cementId, warehouseId: mainWhId } },
            data: { quantity: cementPreStock.wh },
          });
        }
        if (steelId && steelPreStock) {
          await tx.product.update({ where: { id: steelId }, data: { currentStock: steelPreStock.total } });
          await tx.stock.update({
            where: { productId_warehouseId: { productId: steelId, warehouseId: mainWhId } },
            data: { quantity: steelPreStock.wh },
          });
        }
      }, { maxWait: 15000, timeout: 60000 });
      console.log("✓ Test records removed & original inventory restored accurately.");
    }
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("FATAL TEST ERROR:", e);
  process.exit(1);
});
