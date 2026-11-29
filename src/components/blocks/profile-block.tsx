"use client";

import Link from "next/link";
import { motion } from "motion/react";
import {
  IconBrandTelegram,
  IconCalendar,
  IconChevronRight,
  IconHeadset,
  IconPhone,
  IconShieldCog,
  IconUsers,
} from "@tabler/icons-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CHANNELLINK,
  GROUPLINK,
  SUPPORTLINK,
} from "@/lib/constants";
import type { UserModel } from "@/generated/prisma/models";
import type { Serialized } from "@/lib/utils";

export interface ProfileBlockProps {
  user: Serialized<UserModel>;
}

function getInitials(name?: string | null, username?: string | null): string {
  const source = (name?.trim() || username?.trim() || "?").trim();
  const parts = source.split(/\s+/).filter(Boolean).slice(0, 2);
  const initials = parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
  return initials || "?";
}

export function ProfileBlock({ user }: ProfileBlockProps) {
  const displayName =
    user.name?.trim() || user.username?.trim() || "Telegram User";
  const initials = getInitials(user.name, user.username);

  const memberSince = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(user.createdAt));

  return (
    <div className="space-y-6">
      {/* ── Header ───────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            <Avatar className="size-20">
              {user.avatar ? (
                <AvatarImage src={user.avatar} alt={displayName} />
              ) : null}
              <AvatarFallback className="text-xl font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col items-center gap-1">
              <h2 className="text-lg font-semibold">{displayName}</h2>
              {user.username ? (
                <p className="text-sm text-muted-foreground">
                  @{user.username}
                </p>
              ) : null}
              {user.role === "ADMIN" ? (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <IconShieldCog className="size-3" aria-hidden />
                  Admin
                </span>
              ) : null}
            </div>

            <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
              {user.phone ? (
                <span className="inline-flex items-center gap-1">
                  <IconPhone className="size-3" aria-hidden />
                  {user.phone}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <IconCalendar className="size-3" aria-hidden />
                Member since {memberSince}
              </span>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Connect ──────────────────────────── */}
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Connect
        </h3>
        <ItemGroup>
          <Item
            render={
              <a
                href={SUPPORTLINK}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            variant="outline"
          >
            <ItemMedia variant="icon">
              <IconHeadset />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Support</ItemTitle>
              <ItemDescription>Chat with our team</ItemDescription>
            </ItemContent>
            <ItemActions>
              <IconChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </ItemActions>
          </Item>

          <Item
            render={
              <a
                href={CHANNELLINK}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            variant="outline"
          >
            <ItemMedia variant="icon">
              <IconBrandTelegram />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Channel</ItemTitle>
              <ItemDescription>Updates &amp; announcements</ItemDescription>
            </ItemContent>
            <ItemActions>
              <IconChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </ItemActions>
          </Item>

          <Item
            render={
              <a
                href={GROUPLINK}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
            variant="outline"
          >
            <ItemMedia variant="icon">
              <IconUsers />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Community</ItemTitle>
              <ItemDescription>Join the group chat</ItemDescription>
            </ItemContent>
            <ItemActions>
              <IconChevronRight
                className="size-4 text-muted-foreground"
                aria-hidden
              />
            </ItemActions>
          </Item>
        </ItemGroup>
      </section>

      {/* ── Admin (only for ADMIN role) ──────── */}
      {user.role === "ADMIN" ? (
        <section className="space-y-2">
          <h3 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Admin
          </h3>
          <ItemGroup>
            <Item
              render={<Link href="/admin" />}
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 dark:bg-emerald-500/5 dark:hover:bg-emerald-500/10"
            >
              <ItemMedia variant="icon">
                <IconShieldCog className="text-emerald-600 dark:text-emerald-400" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Admin panel</ItemTitle>
                <ItemDescription>
                  Manage products, orders &amp; users
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <IconChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden
                />
              </ItemActions>
            </Item>
          </ItemGroup>
        </section>
      ) : null}
    </div>
  );
}

// ─────────────────────────────────────────────
// Skeleton
// ─────────────────────────────────────────────

export function ProfileBlockSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-6">
          <Skeleton className="size-20 rounded-full" />
          <div className="flex flex-col items-center gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-36" />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <Skeleton className="h-3 w-20" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}