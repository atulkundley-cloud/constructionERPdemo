import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/AuthContext";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: BRAND.fullTitle,
  description: BRAND.description,
  manifest: "/manifest.json",
  icons: {
    icon: BRAND.faviconUrl,
    apple: BRAND.faviconUrl,
  },
};

export const viewport: Viewport = {
  themeColor: BRAND.colors.primary,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full bg-slate-50">
      <body className="h-full flex flex-col font-sans antialiased text-slate-900">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
