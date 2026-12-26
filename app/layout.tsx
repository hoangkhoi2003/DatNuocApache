import type { Metadata } from "next";
import "./globals.css";
import "./celebration-orders.css";
import "./menu-items.css";
import "./multi-shop.css";
import "./admin-mobile.css";
import "./admin.css";
import "./order-mobile.css";
import "./glass-nav.css";
import { FestiveProvider } from "./festive";

export const metadata: Metadata = {
  title: "tramnuocvero",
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
      <body className="antialiased"><FestiveProvider>{children}</FestiveProvider></body>
    </html>
  );
}
