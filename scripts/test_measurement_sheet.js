/**
 * Automated E2E test for Client Measurement Sheet feature:
 * 1. Exact formula verification matching uploaded reference format (SLAB..REST AMOUNT)
 * 2. Auth & RBAC enforcement (ADMIN allowed, BILLING/STORE blocked 403/307, UNAUTH 401)
 * 3. Real DB Create / Read / Update / Duplicate / Archive / Delete persistence
 * 4. SSR route checks & existing ERP endpoints smoke check
 */
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const BASE_URL = "http://localhost:3000";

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

async function login(email, password) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) return res.headers.get("set-cookie").split(";")[0];
    if (attempt < 3 && res.status === 500) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    throw new Error(`Login failed for ${email}: ${res.status}`);
  }
}

async function api(path, cookie, method = "GET", body = null) {
  const opts = {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, opts);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function run() {
  console.log("=========================================================");
  console.log("DEMO ERP - MEASUREMENT SHEET E2E SUITE");
  console.log("=========================================================");

  const adminCookie = await login("demo@demo-erp.local", "admin123");
  const billingCookie = await login("billing@demo-erp.local", "billing123");
  const storeCookie = await login("store@demo-erp.local", "store123");
  assert(Boolean(adminCookie && billingCookie && storeCookie), "Logged in as ADMIN, BILLING, STORE");

  // 1. Auth & RBAC
  const unauthApi = await api("/api/measurement-sheets", "");
  assert(unauthApi.status === 401, "Unauthenticated access to /api/measurement-sheets blocked (401)");

  const billingApi = await api("/api/measurement-sheets", billingCookie);
  assert(billingApi.status === 403, "BILLING role blocked from /api/measurement-sheets API (403)");

  const storeApi = await api("/api/measurement-sheets", storeCookie);
  assert(storeApi.status === 403, "STORE role blocked from /api/measurement-sheets API (403)");

  const billingPage = await fetch(`${BASE_URL}/measurement-sheets`, {
    headers: { Cookie: billingCookie },
    redirect: "manual",
  });
  assert(
    billingPage.status === 307 && (billingPage.headers.get("location") || "").includes("denied=measurement_sheets"),
    "BILLING role redirected by middleware from /measurement-sheets (307)"
  );

  // 2. Pick existing customer & site via API (preserving all existing data)
  const custList = await api("/api/customers", adminCookie);
  const siteList = await api("/api/sites", adminCookie);
  const customer = (custList.json.data || []).find((c) => c.isActive !== false) || custList.json.data?.[0];
  const site = (siteList.json.data || []).find((s) => s.customerId === customer?.id && !s.isArchived) || null;
  assert(Boolean(customer), `Using existing client: ${customer?.name}`);

  // 3. Create Measurement Sheet matching exact uploaded format numbers
  const uniqueSheetNo = `MS-E2E-${Date.now()}`;
  const createPayload = {
    sheetNumber: uniqueSheetNo,
    sheetDate: "2026-11-30",
    customerId: customer.id,
    siteId: site?.id || null,
    companyTitle: "DEMO",
    companySubtitle: "100 Business Park, Ring Road Phase 2, Pune - +91 90000 12345",
    sheetTitle: "MEASUREMENT SHEET",
    items: [
      {
        serialNumber: "1",
        title: "SLAB",
        mode: "GROUPED",
        totalLabel: "TOTAL SLAB",
        unit: "SQFT",
        rate: 1150,
        addSpacerAfter: true,
        rows: [
          { operation: "ADD", particular: "SLAB", length: 67.583, breadth: 20, number: 2, unit: "SQFT" },
          { operation: "LESS", particular: "LESS ( - )", length: 13.416, breadth: 8.5, number: "", unit: "SQFT" },
        ],
      },
      {
        serialNumber: "2",
        title: "TOWER",
        mode: "DIRECT",
        unit: "SQFT",
        addSpacerAfter: false,
        rows: [
          { operation: "ADD", particular: "TOWER", length: 13.667, breadth: 15.583, number: "", unit: "SQFT", rate: 1150 },
        ],
      },
      {
        serialNumber: "3",
        title: "PARAPEET",
        mode: "GROUPED",
        totalLabel: "TOTAL PARAPEET",
        unit: "SQFT",
        rate: 225,
        addSpacerAfter: false,
        rows: [
          { operation: "ADD", particular: "PARAPEET", length: 162, breadth: 3.5, number: "", unit: "SQFT" },
          { operation: "ADD", particular: "-", length: 59, breadth: 1, number: "", unit: "SQFT" },
        ],
      },
      {
        serialNumber: "4",
        title: "NAALI",
        mode: "DIRECT",
        unit: "SQFT",
        addSpacerAfter: false,
        rows: [{ operation: "ADD", particular: "NAALI", length: 40, breadth: 1.5, number: "", unit: "SQFT", rate: 225 }],
      },
      {
        serialNumber: "5",
        title: "SEPTIC TANK",
        mode: "DIRECT",
        unit: "SQFT",
        addSpacerAfter: false,
        rows: [{ operation: "ADD", particular: "SEPTIC TANK", length: 10, breadth: 9, number: "", unit: "SQFT", rate: 825 }],
      },
      {
        serialNumber: "6",
        title: "EXTRA PLINTH WORK",
        mode: "DIRECT",
        unit: "SQFT",
        addSpacerAfter: false,
        rows: [
          { operation: "ADD", particular: "EXTRA PLINTH", length: 65, breadth: 2, number: 3, unit: "SQFT", rate: 225 },
          { operation: "ADD", particular: "WORK", length: 20, breadth: 2, number: 5, unit: "SQFT", rate: 225 },
        ],
      },
    ],
    deductions: [
      { label: "ADVANCE", operator: "", amount: 2400000 },
      { label: "TOTAL KHARCHA AYEGA", operator: "+", amount: 366705 },
    ],
  };

  const created = await api("/api/measurement-sheets", adminCookie, "POST", createPayload);
  assert(created.status === 201 && created.json.success, `Created measurement sheet ${uniqueSheetNo}`);
  const sheet = created.json.data;

  // Verify exact numbers from uploaded sheet
  assert(sheet.items[0].netQty === 2589.284, `SLAB net qty accurate: ${sheet.items[0].netQty} === 2589.284`);
  assert(sheet.items[0].amount === 2977676.6, `SLAB amount accurate: ${sheet.items[0].amount} === 2977676.6`);
  assert(sheet.items[1].rows[0].qty === 212.97286, `TOWER qty accurate: ${sheet.items[1].rows[0].qty} === 212.97286`);
  assert(sheet.items[1].amount === 244918.79, `TOWER amount accurate: ${sheet.items[1].amount} === 244918.79`);
  assert(sheet.items[2].netQty === 626, `PARAPEET net qty accurate: ${sheet.items[2].netQty} === 626`);
  assert(sheet.items[2].amount === 140850, `PARAPEET amount accurate: ${sheet.items[2].amount} === 140850`);
  assert(sheet.totalAmount === 3583945.39, `TOTAL RS accurate: ${sheet.totalAmount} === 3583945.39`);
  assert(sheet.totalDeductions === 2766705, `Total Deductions accurate: ${sheet.totalDeductions} === 2766705`);
  assert(sheet.restAmount === 817240.39, `REST AMOUNT accurate: ${sheet.restAmount} === 817240.39`);

  // 4. Duplicate sheetNumber rejected
  const dupRes = await api("/api/measurement-sheets", adminCookie, "POST", createPayload);
  assert(dupRes.status === 409, "Duplicate measurement sheet number rejected (409)");

  // 5. Update & recalculate check
  const updatedPayload = {
    ...createPayload,
    deductions: [
      { label: "ADVANCE", operator: "", amount: 2500000 },
      { label: "TOTAL KHARCHA AYEGA", operator: "+", amount: 366705 },
    ],
  };
  const putRes = await api(`/api/measurement-sheets/${sheet.id}`, adminCookie, "PUT", updatedPayload);
  assert(putRes.status === 200 && putRes.json.data.restAmount === 717240.39, `Updated REST AMOUNT accurately: ${putRes.json.data?.restAmount}`);

  // 6. SSR UI Routes & Existing ERP Smoke Checks
  for (const route of ["/measurement-sheets", "/measurement-sheets/new", `/measurement-sheets/${sheet.id}`, "/dashboard", "/sites", "/sales"]) {
    const htmlRes = await fetch(`${BASE_URL}${route}`, { headers: { Cookie: adminCookie }, redirect: "manual" });
    const html = await htmlRes.text();
    const ok = htmlRes.status === 200 && !html.includes("__next_error__");
    assert(ok, `UI route ${route} rendered HTTP 200 without Next error`);
  }

  // 7. Archive & Cleanup
  const archRes = await api(`/api/measurement-sheets/${sheet.id}`, adminCookie, "PUT", { isArchived: true });
  assert(archRes.status === 200 && archRes.json.data.isArchived === true, "Archived measurement sheet cleanly");

  const delRes = await api(`/api/measurement-sheets/${sheet.id}?permanent=true`, adminCookie, "DELETE");
  assert(delRes.status === 200 && delRes.json.deleted === true, "Cleaned up synthetic E2E measurement sheet");

  try {
    await prisma.auditLog.deleteMany({ where: { recordId: sheet.id } });
  } catch {
    // Ignore transient direct DB cleanup error if remote pool closed
  }

  console.log("\n=========================================================");
  console.log(`MEASUREMENT SHEET TEST RESULT: ${passed} Passed, ${failed} Failed`);
  console.log("=========================================================");

  if (failed > 0) process.exit(1);
}

run()
  .catch((err) => {
    console.error("Test error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
