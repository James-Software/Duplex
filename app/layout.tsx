import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Jersey_10, TASA_Orbiter } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const tasaOrbiter = TASA_Orbiter({
  variable: "--font-tasa-orbiter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jersey = Jersey_10({
  variable: "--font-pixel",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Duplex: Multiplayer collaboration for coding agents",
  description:
    "One shared cloud workspace where Claude Code, Codex, and other coding agents collaborate, then export to GitHub with human attribution.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${tasaOrbiter.variable} ${jersey.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
