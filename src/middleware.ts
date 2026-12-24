import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "demo_erp_session";

function isDemoMode(): boolean {
  const val = process.env.DEMO_MODE ?? process.env.NEXT_PUBLIC_DEMO_MODE;
  if (val === "false" || val === "0") return false;
  if (val === "true" || val === "1") return true;
  return process.env.NODE_ENV !== "production";
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const demoEnabled = isDemoMode();

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);

  let userRole: string | null = null;
  let isAuthenticated = false;

  if (sessionCookie?.value) {
    try {
      const decoded = atob(sessionCookie.value);
      const parsed = JSON.parse(decoded);
      if (parsed && parsed.id && parsed.role) {
        isAuthenticated = true;
        userRole = parsed.role;
      }
    } catch {
      isAuthenticated = false;
    }
  }

  // Protected paths that require authentication
  const protectedPrefixes = [
    "/dashboard",
    "/sales",
    "/purchase",
    "/inventory",
    "/products",
    "/customers",
    "/suppliers",
    "/payments",
    "/accounts",
    "/quotations",
    "/reports",
    "/settings",
    "/sites",
    "/measurement-sheets",
  ];

  const isProtected = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
  );

  // Demo Mode: landing on "/" opens directly into the dashboard via auto-auth
  if (pathname === "/" && demoEnabled) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    const demoUrl = new URL("/api/auth/demo", request.url);
    demoUrl.searchParams.set("callbackUrl", "/dashboard");
    return NextResponse.redirect(demoUrl);
  }

  // If user tries to access protected page while unauthenticated
  if (isProtected && !isAuthenticated) {
    if (demoEnabled) {
      // Auto-authenticate dedicated demo user and return directly to requested page
      const demoUrl = new URL("/api/auth/demo", request.url);
      demoUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(demoUrl);
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If user is already authenticated and visits /login -> redirect to /dashboard
  if (pathname === "/login" && isAuthenticated && !request.nextUrl.searchParams.get("manual")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // SERVER-SIDE ROLE-BASED ACCESS CONTROL (DIRECT URL GUARDS)
  if (isAuthenticated && userRole) {
    // 1. Settings & Users management: Strictly Owner/Admin only
    if (pathname.startsWith("/settings")) {
      if (userRole !== "ADMIN") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "settings");
        return NextResponse.redirect(url);
      }
    }

    // 2. Sensitive Profit and Loss Report: Strictly Admin only
    if (pathname.startsWith("/reports/profit")) {
      if (userRole !== "ADMIN") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "profit");
        return NextResponse.redirect(url);
      }
    }

    // 3. Restricted Banking and Ledgers: Cash & Bank, Supplier Ledger, Payables are Admin only
    if (
      pathname.startsWith("/accounts/cash-bank") ||
      pathname.startsWith("/accounts/supplier-ledger") ||
      pathname.startsWith("/accounts/payables")
    ) {
      if (userRole !== "ADMIN") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "accounts");
        return NextResponse.redirect(url);
      }
    }

    // 4. Purchase Operations: Accessible only by Admin and Store
    if (pathname.startsWith("/purchase")) {
      if (userRole !== "ADMIN" && userRole !== "STORE") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "purchase");
        return NextResponse.redirect(url);
      }
    }

    // 5. Sales & Quotations: Accessible only by Admin and Billing
    if (pathname.startsWith("/sales") || pathname.startsWith("/quotations")) {
      if (userRole !== "ADMIN" && userRole !== "BILLING") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "sales");
        return NextResponse.redirect(url);
      }
    }

    // 6. Stock Variance & Godown Management: Accessible only by Admin and Store
    if (
      pathname.startsWith("/inventory/adjustments") ||
      pathname.startsWith("/inventory/godowns")
    ) {
      if (userRole !== "ADMIN" && userRole !== "STORE") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "inventory");
        return NextResponse.redirect(url);
      }
    }

    // 7. Site Financial Payments: Accessible only by Admin and Billing
    if (pathname.startsWith("/sites/payments")) {
      if (userRole !== "ADMIN" && userRole !== "BILLING") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "site_payments");
        return NextResponse.redirect(url);
      }
    }

    // 8. Creating new sites: Accessible only by Admin and Billing
    if (pathname === "/sites/new") {
      if (userRole !== "ADMIN" && userRole !== "BILLING") {
        const url = new URL("/sites", request.url);
        url.searchParams.set("denied", "sites");
        return NextResponse.redirect(url);
      }
    }

    // 9. Client Measurement Sheets: Strictly Admin only
    if (pathname.startsWith("/measurement-sheets")) {
      if (userRole !== "ADMIN") {
        const url = new URL("/dashboard", request.url);
        url.searchParams.set("denied", "measurement_sheets");
        return NextResponse.redirect(url);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes (except /api/auth)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, images/
     */
    "/((?!api|_next/static|_next/image|images|favicon.ico).*)",
  ],
};
