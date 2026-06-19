import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agora - AI Research Analyst",
  description:
    "Agentic, MCP-powered AI research analyst for equities & crypto. Educational demo, not investment advice.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
