import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocIntel",
  description: "Enterprise document-intelligence showcase",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            DocIntel
          </Link>
          <nav>
            <Link href="/chat">Chat (RAG)</Link>
            <Link href="/agent">Agent</Link>
            <Link href="/evals">Evals</Link>
            <Link href="/feedback">Feedback</Link>
          </nav>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
