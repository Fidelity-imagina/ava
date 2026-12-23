import type { Metadata } from "next";
import "@fidelity-imagina/ui/styles.css";
import "./globals.css";
import { ToastProvider } from "@fidelity-imagina/ui";
import { appName } from "@/lib/appName";

export async function generateMetadata(): Promise<Metadata> {
  const name = await appName();
  return {
    title: { default: name, template: `%s · ${name}` },
    description: "imagina's AI colleague. She knows how imagina works, and she'll tell you when she doesn't.",
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU" className="atl-base">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
