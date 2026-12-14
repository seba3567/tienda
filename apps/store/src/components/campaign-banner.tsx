"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Flame, Timer } from "lucide-react";
import { useMeta } from "./providers";

interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function calcRemaining(endsAt: string): Remaining {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const total = Math.floor(diff / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    expired: false,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function CampaignBanner() {
  const { campaign } = useMeta();
  const [rem, setRem] = useState<Remaining | null>(null);

  useEffect(() => {
    if (!campaign?.endsAt) return;
    const tick = () => setRem(calcRemaining(campaign.endsAt));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [campaign]);

  if (!campaign) return null;
  if (rem?.expired) return null;

  return (
    <div className="bg-gradient-to-r from-brand via-indigo-600 to-accent text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-xs font-medium sm:text-sm">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <Flame className="size-4" />
          {campaign.name}
        </span>
        {campaign.text && <span className="text-white/90">{campaign.text}</span>}
        {campaign.discountPct > 0 && (
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-extrabold backdrop-blur">
            -{campaign.discountPct}% OFF
          </span>
        )}
        {rem && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-0.5 font-mono text-xs font-semibold">
            <Timer className="size-3.5" />
            {rem.days > 0 ? `${rem.days}d ` : ""}
            {pad(rem.hours)}:{pad(rem.minutes)}:{pad(rem.seconds)}
          </span>
        )}
        <Link href="/products" className="underline underline-offset-4 hover:text-white/80">
          Ver ofertas →
        </Link>
      </div>
    </div>
  );
}
