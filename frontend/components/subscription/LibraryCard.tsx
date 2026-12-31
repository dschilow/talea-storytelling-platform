import React from 'react';
import { Check, Headphones } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BookCloth } from '../book/bookCloth';
import NavIcon, { type NavIconName } from '../navigation/NavIcon';
import { PLAN_TITLES, type SubscriptionPlan } from '../../constants/planCatalog';
import './subscription.css';

/** Every plan is bound in its own cloth, on the card and on its shelf. */
export const PLAN_CLOTH: Record<SubscriptionPlan, BookCloth | 'raw'> = {
  free: 'raw',
  starter: 'moss',
  familie: 'brick',
  premium: 'midnight',
};

export type CoinUsage = { limit: number | null; used: number; remaining: number | null };

/** Up to this many coins lie on the card one by one; beyond it they become a bar. */
const COINS_SHOWN = 40;

/** One coin per story or doku: brass while it is there, a punched hole once it is spent. */
export const CoinRow: React.FC<{ usage: CoinUsage; icon: NavIconName; label: string }> = ({ usage, icon, label }) => {
  if (usage.limit === null) return null;
  const limit = Math.max(0, usage.limit);
  const left = Math.max(0, Math.min(limit, usage.remaining ?? limit));
  if (limit > COINS_SHOWN) {
    return (
      <div className="sub-bar" role="img" aria-label={label}>
        <i style={{ width: `${limit ? (left / limit) * 100 : 0}%` }} />
      </div>
    );
  }
  return (
    <div className="sub-coins" data-few={limit <= 5 || undefined} role="img" aria-label={label}>
      {Array.from({ length: limit }, (_, index) => (
        <span key={index} className="sub-coin" data-spent={index < limit - left || undefined} style={{ '--i': index } as React.CSSProperties}>
          <NavIcon name={icon} active className="h-[56%] w-[56%]" />
        </span>
      ))}
    </div>
  );
};

/** One line of the punch card: what it buys, how many are left, the coins themselves. */
export const CoinLine: React.FC<{ usage: CoinUsage; icon: NavIconName; title: string; note?: string }> = ({ usage, icon, title, note }) => {
  const words = usage.limit === null ? 'unbegrenzt' : `noch ${usage.remaining ?? usage.limit} von ${usage.limit}`;
  return (
    <div className="sub-line">
      <div className="sub-line-head">
        <NavIcon name={icon} active className="h-6 w-6 shrink-0 text-[var(--primary)]" />
        <h4>{title}</h4>
        <strong>{words}</strong>
      </div>
      <CoinRow usage={usage} icon={icon} label={`${title}: ${words}`} />
      {note ? <p>{note}</p> : null}
    </div>
  );
};

/** The family's library card, bound in the cloth of its plan. */
export const LibraryCard: React.FC<{
  plan: SubscriptionPlan;
  /** Start of the month the coins belong to. */
  periodStart?: string | Date | null;
  includes: string[];
  audio: string;
  className?: string;
}> = ({ plan, periodStart, includes, audio, className }) => {
  // The backend counts in UTC months; reading the date in local time could name the month before.
  const month = periodStart ? new Date(periodStart) : new Date();
  const monthName = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month);
  const stamp = new Intl.DateTimeFormat('de-DE', { month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(month);
  return (
    <section className={cn('sub-pass', className)} data-cloth={PLAN_CLOTH[plan]} aria-label={`Euer Plan: ${PLAN_TITLES[plan]}`}>
      <div className="sub-pass-page">
        <p className="sub-pass-kind">Büchereiausweis</p>
        <h3>{PLAN_TITLES[plan]}</h3>
        <p className="sub-pass-month">Gilt für die ganze Familie im {monthName}</p>
      </div>
      <ul>
        <li><Headphones aria-hidden />{audio}</li>
        {includes.map((item) => <li key={item}><Check aria-hidden />{item}</li>)}
      </ul>
      <svg className="sub-stamp" viewBox="0 0 120 120" aria-hidden="true">
        <defs><path id="sub-ring" d="M60 60m-42 0a42 42 0 1 1 84 0a42 42 0 1 1 -84 0" /></defs>
        <g fill="none" stroke="currentColor"><circle cx="60" cy="60" r="56" strokeWidth="3" /><circle cx="60" cy="60" r="34" strokeWidth="1.8" /></g>
        <text fontSize="13" letterSpacing="2.6" fill="currentColor"><textPath href="#sub-ring" startOffset="1%">TALEA BÜCHEREI · TALEA BÜCHEREI ·</textPath></text>
        <text x="60" y="65.5" textAnchor="middle" fontSize="15.5" fontWeight="700" fill="currentColor">{stamp}</text>
      </svg>
    </section>
  );
};

export default LibraryCard;
