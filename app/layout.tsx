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
  title: "C-WAY — Data Mining & Monitoring Tikungan Buta",
  description: "Sistem Peringatan Dini Kecelakaan Tikungan Buta Berbasis IoT, LoRa, dan Supabase Realtime",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://mt0.google.com" />
        <link rel="preconnect" href="https://mt1.google.com" />
        <link rel="preconnect" href="https://mt2.google.com" />
        <link rel="preconnect" href="https://mt3.google.com" />
        <link
          rel="preload"
          as="image"
          href="https://mt2.google.com/vt/lyrs=m&x=211330&y=136540&z=18"
          fetchPriority="high"
        />
        <link
          rel="preload"
          as="image"
          href="https://mt3.google.com/vt/lyrs=m&x=211331&y=136540&z=18"
          fetchPriority="high"
        />
      </head>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
