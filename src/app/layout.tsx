import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { StatusBarColour } from "@/components/status-bar-colour";
import "./globals.css";

/** Archivo in its condensed cut, with only the letters Vietnamese needs. Licence: fonts/OFL.txt. */
const display = localFont({ src: "./fonts/archivo-condensed.woff2", weight: "800", variable: "--font-display", fallback: ["Impact", "sans-serif"] });

export const metadata: Metadata = {
  title: { default: "Sức khỏe", template: "%s · Sức khỏe" },
  description: "Theo dõi giấc ngủ, phục hồi, tập luyện và ăn uống.",
  appleWebApp: { capable: true, title: "Sức khỏe", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Every screen starts dark, in both themes.
  themeColor: "#0f1a1d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <StatusBarColour />
      </body>
    </html>
  );
}
