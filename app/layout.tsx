import type { Metadata } from "next";
import "./globals.css";
import { IntentOSProvider } from "@/context/IntentOSContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "WebIntentOS · Intent-Driven Payment Operations",
  description:
    "SNH-WD-05 hackathon solution: turns plain-English goals into permission-checked, verified workflows over real app state.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <IntentOSProvider>
          <AppShell>{children}</AppShell>
        </IntentOSProvider>
      </body>
    </html>
  );
}
