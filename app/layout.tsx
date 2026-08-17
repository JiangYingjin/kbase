import type { Metadata } from "next";
import "./globals.css";
import KBaseShell from "@/components/KBaseShell";

export const metadata: Metadata = {
  title: {
    default: "KBase",
    template: "%s · KBase",
  },
  description:
    "KBase — 统一知识库索引与全文检索引擎（docs / rules / skills / notes）",
  applicationName: "KBase",
  icons: {
    icon: "/icon.svg",
    apple: "/apple-icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh">
      <body>
        <KBaseShell />
        {children}
      </body>
    </html>
  );
}
