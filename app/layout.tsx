import type { Metadata } from "next";
import { BRAND_NAME } from "../lib/model";
import "./globals.css";
import "./celebration-orders.css";
import "./menu-items.css";

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: "Đặt nước trong đây nhe.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased">{children}</body>
    </html>
  );
}
