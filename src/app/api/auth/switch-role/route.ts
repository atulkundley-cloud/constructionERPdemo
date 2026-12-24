import { NextResponse } from "next/server";
import { getCurrentUser, setSession, Role } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BRAND, isDemoModeEnabled } from "@/lib/brand";

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Only Owner/Admin OR explicit Demo Mode users are allowed to switch demo roles
    if (currentUser.role !== "ADMIN" && !(isDemoModeEnabled() && currentUser.isDemo)) {
      return NextResponse.json(
        { error: "Forbidden. Privilege escalation prevented. Only Owner/Admin can simulate roles." },
        { status: 403 }
      );
    }

    const { role } = await request.json();
    const validRoles: Role[] = ["ADMIN", "BILLING", "STORE"];

    if (!validRoles.includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const emailMap: Record<Role, string> = {
      ADMIN: BRAND.demo.adminEmail,
      BILLING: BRAND.demo.billingEmail,
      STORE: BRAND.demo.storeEmail,
    };

    const user = await prisma.user.findUnique({
      where: { email: emailMap[role as Role] },
    });

    if (user && user.isActive) {
      await setSession({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role as Role,
        phone: user.phone,
        permissions: user.permissions,
        isDemo: isDemoModeEnabled(),
      });
      return NextResponse.json({ success: true, role });
    }

    if (isDemoModeEnabled()) {
      const nameMap: Record<Role, string> = {
        ADMIN: "Demo Admin",
        BILLING: "Demo Billing Desk",
        STORE: "Demo Store Manager",
      };
      await setSession({
        id: `demo-${role.toLowerCase()}`,
        name: nameMap[role as Role],
        username: `demo_${role.toLowerCase()}`,
        email: emailMap[role as Role],
        role: role as Role,
        phone: "+91 90000 00000",
        isDemo: true,
      });
      return NextResponse.json({ success: true, role });
    }

    return NextResponse.json({ error: "Target role user not found" }, { status: 404 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
