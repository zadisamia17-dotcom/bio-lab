import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";

const cairo = Cairo({ subsets: ["arabic", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Bio-Lab 2AS | علوم الطبيعة والحياة",
  description: "منصة تفاعلية لمادة علوم الطبيعة والحياة - السنة الثانية ثانوي علوم تجريبية - المنهاج الجزائري",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.className} bg-slate-950 text-slate-100 antialiased`}>
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="min-w-0 flex-1 pb-20 md:pb-0">{children}</div>
        </div>
      </body>
    </html>
  );
}