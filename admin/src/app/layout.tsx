import type { Metadata, Viewport } from "next";
import "@fontsource-variable/onest";
import { Toaster } from "@/lib/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Монгол бөх: Админ", template: "%s · Монгол бөх" },
  description: "Холбооны ажилтны хэсэг",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#12309B", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn">
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
