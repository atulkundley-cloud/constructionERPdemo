import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Only PNG, JPG, WEBP, and PDF files are supported" },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "File exceeds maximum allowed size of 5 MB" },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "uploads", "sites");
    await mkdir(uploadDir, { recursive: true });

    const ext = path.extname(file.name || "").replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
    const safeName = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}${ext}`;
    const targetPath = path.join(uploadDir, safeName);

    const bytes = await file.arrayBuffer();
    await writeFile(targetPath, Buffer.from(bytes));

    return NextResponse.json({
      success: true,
      data: {
        url: `/api/sites/files/${safeName}`,
        name: file.name,
        size: file.size,
        mimeType: file.type,
      },
    });
  } catch (error: any) {
    console.error("POST /api/sites/upload error:", error);
    return NextResponse.json({ error: error.message || "Upload failed" }, { status: 500 });
  }
}
