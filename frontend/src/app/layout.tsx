import type { Metadata, Viewport } from "next";
import { Fraunces, Instrument_Sans } from "next/font/google";
import "./globals.css";
import NoAdviceNotice from "@/components/NoAdviceNotice";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display", axes: ["opsz"] });
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Plainly",
  description: "What today's news means for your money, in plain English.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = { themeColor: "#F5F0E6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        {children}
        <NoAdviceNotice />
      </body>
    </html>
  );
}
