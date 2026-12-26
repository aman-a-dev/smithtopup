import { Suspense } from "react";
import { IconUser } from "@tabler/icons-react";

import { getUser } from "@/lib/auth/get-user";
import { getInvitationData } from "@/actions/invitation";
import { serializeDecimals } from "@/lib/utils";
import {
  ProfileBlock,
  ProfileBlockSkeleton,
} from "@/components/blocks/profile-block";
import { ReferralCard } from "@/components/blocks/referral-card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { AnimatedThemeToggler } from "@/components/common/animated-theme-toggler"


export default function ProfilePage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-6 pb-24">
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">Profile</h1>
          <p className="text-sm text-muted-foreground">
            Your account and quick links.
          </p>
        </div>
        <AnimatedThemeToggler />
      </header>

      <Suspense fallback={<ProfileBlockSkeleton />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  let user: Awaited<ReturnType<typeof getUser>>;

  try {
    user = await getUser();
  } catch {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconUser />
          </EmptyMedia>
          <EmptyTitle>Couldn&apos;t load profile</EmptyTitle>
          <EmptyDescription>
            Something went wrong. Please try again later.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (!user) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <IconUser />
          </EmptyMedia>
          <EmptyTitle>Sign in required</EmptyTitle>
          <EmptyDescription>
            Open this app inside Telegram to view your profile.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const invitation = await getInvitationData();
  return (
    <div className="space-y-6">
      <ProfileBlock user={serializeDecimals(user)} />
      <ReferralCard {...invitation} />
    </div>
  );
}
