import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "KBase",
    template: "%s · KBase",
  },
  description:
    "KBase — 统一知识库索引与全文检索引擎（docs / rules / skills / scripts）",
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
      <body>{children}</body>
    </html>
  );
}
