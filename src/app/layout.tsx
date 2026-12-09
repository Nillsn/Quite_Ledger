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
  viewportFit: "cover",
  themeColor: "#018C65",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
