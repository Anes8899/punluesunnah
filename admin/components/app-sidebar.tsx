"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BookOpen, Heart, LayoutList, type LucideIcon } from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"

// Only pages that exist in the admin. Add Duas, Hadith, etc. here once they have pages.
const nav: { title: string; href: string; icon: LucideIcon }[] = [
  { title: "Overview", href: "/", icon: LayoutList },
  { title: "Aqidah", href: "/aqidah", icon: BookOpen },
  { title: "Akhlaq", href: "/akhlaq", icon: Heart },
]

export function AppSidebar() {
  const pathname = usePathname()
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 pt-4 pb-2 group-data-[collapsible=icon]:px-2">
        <Link href="/" className="rounded-sm text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <span className="group-data-[collapsible=icon]:hidden">Punluesunnah</span>
          <span className="hidden text-center group-data-[collapsible=icon]:block">P</span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {nav.map(({ title, href, icon: Icon }) => (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    isActive={isActive(href)}
                    tooltip={title}
                    className="data-active:font-semibold data-active:shadow-[0_0_0_1px_var(--rule)]"
                    render={<Link href={href} />}
                  >
                    <Icon />
                    <span>{title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="hidden md:flex">
        <SidebarTrigger />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
