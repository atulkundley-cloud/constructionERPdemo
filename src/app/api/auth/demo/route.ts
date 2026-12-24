import { NextResponse } from "next/server";
import { setSession, Role } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BRAND, isDemoModeEnabled, hasConfiguredDatabase } from "@/lib/brand";
import bcrypt from "bcryptjs";

/**
 * Automatic Demo Login Route
 * Strictly enabled ONLY when DEMO_MODE=true (or non-production default).
 * Never bypasses authentication in production mode.
 */
export async function GET(request: Request) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: "Demo mode is disabled in this environment." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawCallback = searchParams.get("callbackUrl") || "/dashboard";
  const callbackUrl = rawCallback.startsWith("/") ? rawCallback : "/dashboard";
  const requestedRole = (searchParams.get("role") || "ADMIN").toUpperCase();
  const role: Role =
    requestedRole === "BILLING" || requestedRole === "STORE"
      ? (requestedRole as Role)
      : "ADMIN";

  const emailMap: Record<Role, string> = {
    ADMIN: BRAND.demo.adminEmail,
    BILLING: BRAND.demo.billingEmail,
    STORE: BRAND.demo.storeEmail,
  };

  const nameMap: Record<Role, string> = {
    ADMIN: "Demo Admin",
    BILLING: "Demo Billing Desk",
    STORE: "Demo Store Manager",
  };

  const targetEmail = emailMap[role];

  if (!hasConfiguredDatabase()) {
    await setSession({
      id: `demo-${role.toLowerCase()}`,
      name: nameMap[role],
      username: `demo_${role.toLowerCase()}`,
      email: targetEmail,
      role,
      phone: "+91 90000 00000",
      isDemo: true,
    });
    return NextResponse.redirect(new URL(callbackUrl, request.url));
  }

  try {
    let user = await prisma.user.findUnique({ where: { email: targetEmail } });

    if (!user) {
      // Fallback: pick any active user matching the role if seeded differently
      user = await prisma.user.findFirst({
        where: { role, isActive: true },
        orderBy: { createdAt: "asc" },
      });
    }

    if (!user) {
      const passwordHash = await bcrypt.hash("demo-user-erp", 10);
      user = await prisma.user.create({
        data: {
          name: nameMap[role],
          email: targetEmail,
          username: `demo_${role.toLowerCase()}`,
          passwordHash,
          role,
          phone: "+91 90000 00000",
          isActive: true,
        },
      });
    }

    await setSession({
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role as Role,
      phone: user.phone,
      permissions: user.permissions,
      isDemo: true,
    });
  } catch (error) {
    console.error("Demo auto-login database lookup failed, using read-only demo session:", error);
    // Do NOT silently swallow in production; this branch only runs in explicit demo mode.
    await setSession({
      id: `demo-${role.toLowerCase()}`,
      name: nameMap[role],
      username: `demo_${role.toLowerCase()}`,
      email: targetEmail,
      role,
      phone: "+91 90000 00000",
      isDemo: true,
    });
  }

  return NextResponse.redirect(new URL(callbackUrl, request.url));
}
