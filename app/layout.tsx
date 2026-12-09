import type { Metadata } from "next";
import "./globals.css";
import "./celebration-orders.css";
import "./menu-items.css";
import "./multi-shop.css";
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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased"><FestiveProvider>{children}</FestiveProvider></body>
    </html>
  );
}
