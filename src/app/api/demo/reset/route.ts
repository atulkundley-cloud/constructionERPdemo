import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isDemoModeEnabled } from "@/lib/brand";
import { resetAndSeedDemoData } from "@/lib/demo-seed";

export async function POST() {
  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: "Demo reset is disabled outside Demo Mode." },
      { status: 403 }
    );
  }

  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && !user.isDemo)) {
    return NextResponse.json(
      { error: "Only Demo Admin can reset demo data." },
      { status: 403 }
    );
  }

  try {
    const summary = await resetAndSeedDemoData();
    return NextResponse.json({
      success: true,
      message: "Demo data has been restored to its original sample state.",
      summary,
    });
  } catch (error: any) {
    console.error("POST /api/demo/reset error:", error);
    return NextResponse.json(
      {
        error:
          "Could not reset demo database. Verify that DATABASE_URL points to a live, dedicated PostgreSQL demo database.",
        details: error.message,
      },
      { status: 500 }
    );
  }
}
