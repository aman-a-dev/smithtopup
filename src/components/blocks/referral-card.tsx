"use client";

import { useState } from "react";
import { IconCheck, IconCopy, IconGift, IconUsers } from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type ReferralCardProps = {
  referralLink: string;
  balanceEtb: number;
  rewardPerReferralEtb: number;
  referrals: { id: string; avatar: string | null; name: string; username: string | null; joinedAt: string }[];
};

export function ReferralCard({ referralLink, balanceEtb, rewardPerReferralEtb, referrals }: ReferralCardProps) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy your referral link", referralLink);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><IconGift className="size-5 text-primary" /> Refer friends</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">Invite friends to start the bot. You earn {rewardPerReferralEtb} ETB for each successful invitation.</p>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 truncate rounded-md border bg-muted/40 px-3 py-2 text-sm" title={referralLink}>{referralLink}</div>
          <Button type="button" variant="outline" size="icon" onClick={copyLink} aria-label="Copy referral link">
            {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Referral balance</p><p className="mt-1 text-xl font-semibold">{balanceEtb.toLocaleString()} ETB</p></div>
          <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Successful referrals</p><p className="mt-1 flex items-center gap-1 text-xl font-semibold"><IconUsers className="size-4" /> {referrals.length}</p></div>
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Your referrals</h3>
          {referrals.length === 0 ? <p className="text-sm text-muted-foreground">No invitations yet. Share your link to get started.</p> : (
            <ul className="divide-y rounded-md border">
              {referrals.map((referral) => (
                <li key={referral.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar className="size-8 shrink-0">
                      {referral.avatar?.match(/^https?:\/\//) ? <AvatarImage src={referral.avatar} alt={referral.name} referrerPolicy="no-referrer" /> : null}
                      <AvatarFallback className="text-[10px]">{referral.name.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm">{referral.name}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{new Date(referral.joinedAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
