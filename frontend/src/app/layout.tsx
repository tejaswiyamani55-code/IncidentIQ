import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IncidentIQ — AI Incident Response with Hindsight Memory",
  description:
    "AI-powered incident investigation agent that learns from confirmed resolutions using Hindsight Cloud and Groq.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
