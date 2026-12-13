import type { Metadata } from "next";
import {
  Battambang,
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

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Book content is mostly Arabic; Naskh is the clearest script style for reading it.
const notoNaskhArabic = Noto_Naskh_Arabic({
  variable: "--font-noto-naskh-arabic",
  subsets: ["arabic"],
});

// Kantumruy Pro is the UI face for both Latin and Khmer text;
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
  description: "Manage the books and translations published on Punluesunnah",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistMono.variable} ${notoNaskhArabic.variable} ${kantumruyPro.variable} ${battambang.variable} ${khmer.variable} h-full antialiased`}
    >
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before hydration. */}
      <body className="min-h-full" suppressHydrationWarning>
        <TooltipProvider>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset className="bg-background">
              {/* Only shown below md, where the sidebar becomes a drawer. */}
              <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur md:hidden">
                <SidebarTrigger />
                <span className="text-sm font-medium">Punluesunnah Admin</span>
              </header>
              {children}
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
