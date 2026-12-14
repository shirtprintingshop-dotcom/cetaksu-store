import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "CETAKSU — Kedai Cetakan & Merchandise",
    template: "%s | CETAKSU",
  },
  description:
    "Sublimation, Merchandise, Sulaman, DTF & Silkscreen — Tempahan & Katalog CETAKSU.",
  icons: {
    icon: "/logo-cetaksu.png",
    shortcut: "/logo-cetaksu.png",
    apple: "/logo-cetaksu.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
