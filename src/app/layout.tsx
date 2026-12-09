import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "QuiteLedger — Shop Inventory, Sales & Due Ledger",
    template: "%s | QuiteLedger",
  },
  description:
    "Mobile-first inventory, billing, and customer credit ledger for independent shops.",
  applicationName: "QuiteLedger",
  appleWebApp: {
    capable: true,
    title: "QuiteLedger",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "QuiteLedger — Shop Inventory, Sales & Due Ledger",
    description:
      "Mobile-first inventory, billing, and customer credit ledger for independent shops.",
    siteName: "QuiteLedger",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "QuiteLedger — Shop Inventory, Sales & Due Ledger",
    description:
      "Mobile-first inventory, billing, and customer credit ledger for independent shops.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#059669",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#f6f8fa] font-sans text-[#0f172a] selection:bg-emerald-100 selection:text-emerald-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
