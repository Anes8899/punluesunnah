import type { Metadata } from "next";
import {
  Battambang,
  Geist,
  Geist_Mono,
  Kantumruy_Pro,
  Khmer,
  Noto_Naskh_Arabic,
} from "next/font/google";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Book content is mostly Arabic; Naskh is the clearest script style for reading it.
const notoNaskhArabic = Noto_Naskh_Arabic({
  variable: "--font-noto-naskh-arabic",
  subsets: ["arabic"],
});

// Khmer fonts. Kantumruy Pro is the default for Khmer text in the UI;
// Battambang and Khmer are available via `font-battambang` / `font-khmer-classic`.
const kantumruyPro = Kantumruy_Pro({
  variable: "--font-kantumruy-pro",
  subsets: ["khmer", "latin"],
  style: ["normal", "italic"],
});

const battambang = Battambang({
  variable: "--font-battambang-src",
  subsets: ["khmer", "latin"],
  weight: ["100", "300", "400", "700", "900"],
});

const khmer = Khmer({
  variable: "--font-khmer-src",
  subsets: ["khmer"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Punluesunnah Admin",
  description: "Admin dashboard for Punluesunnah",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${notoNaskhArabic.variable} ${kantumruyPro.variable} ${battambang.variable} ${khmer.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <TooltipProvider>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
              <header className="flex h-12 items-center gap-2 border-b px-4">
                <SidebarTrigger />
              </header>
              {children}
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
