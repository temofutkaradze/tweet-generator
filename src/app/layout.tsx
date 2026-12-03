import type { Metadata } from "next";
import Script from "next/script";
import { themeBootstrapScript } from "@/lib/theme-constants";
import "./globals.css";

export const metadata: Metadata = {
  title: "Postcraft — Social Post Studio",
  description: "Create, customize, and export polished social post artwork in your browser.",
  icons: { apple: "/icon-512.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-ui-theme="light" suppressHydrationWarning>
      <body>
        <Script id="postcraft-theme-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        {children}
      </body>
    </html>
  );
}
