"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  IconHome,
  IconClipboardList,
  IconUser,
  IconHeart,
  IconCreditCard,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", label: "Home", icon: IconHome },
  { href: "/favourites", label: "Favourites", icon: IconHeart },
  { href: "/orders", label: "Orders", icon: IconClipboardList },
  { href: "/payments", label: "Payments", icon: IconCreditCard },
  { href: "/profile", label: "Profile", icon: IconUser },
];

export default function BottomNav() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
    >
      <div className="mx-auto max-w-md rounded-2xl border border-border/70 bg-background/90 p-1.5 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.25)] backdrop-blur-xl">
        <ul className="flex items-center justify-around">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);

            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2",
                    "text-[10px] font-medium leading-none transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="bottom-nav-active"
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-primary/10"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                    />
                  )}

                  <motion.span
                    className="relative z-10 flex flex-col items-center gap-1"
                    animate={reduceMotion ? undefined : { y: active ? -1 : 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 24 }}
                  >
                    <Icon
                      aria-hidden="true"
                      className="h-[22px] w-[22px]"
                      strokeWidth={active ? 2.2 : 1.7}
                    />
                    <span>{label}</span>
                  </motion.span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
