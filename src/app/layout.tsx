import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/layout/providers";

export const metadata: Metadata = {
  title: "LLM Cost Optimizer — Token FinOps & Model Routing Analytics",
  description:
    "Analyze your LLM workload, discover smarter model choices, and uncover opportunities to reduce AI API spending.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#FFFFFF] text-[#111827]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
