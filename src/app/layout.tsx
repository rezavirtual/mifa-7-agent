import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Maxus MIFA 7 & MIFA 9 Technical Assistant (Singapore)",
  description:
    "Singapore technical & ownership AI assistant for SAIC Maxus MIFA 7 and MIFA 9. Grounded strictly in official manuals, Cycle & Carriage Singapore specs, SG Owners Telegram Knowledge Base, verified Singapore sources, and YouTube video guides.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
