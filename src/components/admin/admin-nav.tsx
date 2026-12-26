"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  IconMenu2,
  IconLayoutDashboard,
  IconClipboardList,
  IconCreditCard,
  IconUsers,
  IconShoppingBag,
  IconSitemap,
  IconArrowBackUp,
  IconApi,
  IconHandClick,
  IconClipboardCheck,
  IconChevronDown,
  IconActivity,
  IconTicket,
  IconWebhook,
  IconHistory
} from "@tabler/icons-react"



import { cn } from "cn"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"

import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
  DrawerFooter,
} from "@/components/ui/drawer"

type AdminNavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const adminNavItems: AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", icon: IconLayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: IconClipboardList },
  { href: "/admin/payments", label: "Payments", icon: IconCreditCard },
  { href: "/admin/users", label: "Users", icon: IconUsers },
  { href: "/admin/catalog", label: "Catalog", icon: IconSitemap },
  { href: "/admin/products", label: "Products", icon: IconShoppingBag },
  { href: "/admin/manual-products", label: "Manual products", icon: IconHandClick },
  { href: "/admin/manual-orders", label: "Manual orders", icon: IconClipboardCheck },
  { href: "/admin/shop2topup", label: "Shop2Topup", icon: IconApi },
]

// Diagnostic model pages — deliberately NOT main nav items. They live in
// the collapsible below so the everyday nav stays short.
const diagnosticNavItems: AdminNavItem[] = [
  { href: "/admin/subtransactions", label: "Provider sub-transactions", icon: IconActivity },
  { href: "/admin/vouchers", label: "Voucher codes", icon: IconTicket },
  { href: "/admin/webhooks", label: "Webhook events", icon: IconWebhook },
  { href: "/admin/price-history", label: "Product price history", icon: IconHistory },
]

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export default function AdminNav() {
  const pathname = usePathname()
  const [open, setOpen] = React.useState(false)

  return (
    <Drawer open={open} onOpenChange={setOpen} swipeDirection="down">
      <DrawerTrigger
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-border bg-popover px-5 py-2.5 text-sm font-medium text-foreground shadow-lg transition-colors hover:bg-accent hover:text-accent-foreground"
        )}
        aria-label="Open admin navigation"
      >
        <IconMenu2 className="size-4.5" />
        Menu
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Admin Panel</DrawerTitle>
          <DrawerDescription>Manage lotteries, payments, and users</DrawerDescription>
        </DrawerHeader>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
          {adminNavItems.map((item) => {
            const Icon = item.icon
            const active = isActive(pathname, item.href)

            return (
              <DrawerClose key={item.href} render={

                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="size-4.5 shrink-0" />
                  {item.label}
                </Link>
              } />
            )
          })}

          <Collapsible defaultOpen={diagnosticNavItems.some((item) => isActive(pathname, item.href))} className="mt-2 rounded-md border">
            <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
              <span>Diagnostics</span>
              <IconChevronDown className="size-4 shrink-0" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="flex flex-col gap-1 p-2 pt-0">
                {diagnosticNavItems.map((item) => {
                  const Icon = item.icon
                  const active = isActive(pathname, item.href)
                  return (
                    <DrawerClose key={item.href} render={
                      <Link href={item.href} className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors", active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent hover:text-accent-foreground")} aria-current={active ? "page" : undefined}>
                        <Icon className="size-4.5 shrink-0" />{item.label}
                      </Link>
                    } />
                  )
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>
        </nav>

        <DrawerFooter>
          <DrawerClose render={

            <Link
              href="/"
              className={cn(
                "flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <IconArrowBackUp className="size-4.5 shrink-0" />
              Switch to User
            </Link>
          } />
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
