import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, Headphones, Minus } from 'lucide-react';
import type { BillingPlanResource, BillingSubscriptionPlanPeriod } from '@clerk/shared/types';
import {
  AUDIO_BASIC_LIBRARY_MIN_AGE_DAYS, FREE_TRIAL_DAYS, FREE_TRIAL_QUOTAS, PLAN_AUDIO_LIBRARY_ACCESS,
  PLAN_DAILY_LIMITS, PLAN_FEATURE_ROWS, PLAN_ORDER, PLAN_PROFILE_LIMITS, PLAN_QUOTAS,
  PLAN_TAVI_MESSAGES, PLAN_TITLES, RECOMMENDED_PLAN, type AudioLibraryAccess, type SubscriptionPlan,
} from '../../constants/planCatalog';
import NavIcon from '../navigation/NavIcon';
import { formatBillingMoney, priceForPeriod } from './billingPlans';
import { PLAN_CLOTH } from './LibraryCard';
import PlanShelf from './PlanShelf';
import './subscription.css';

const AUDIO_WORDS: Record<AudioLibraryAccess, string> = {
  sample: 'Eine Audio-Doku zur Probe',
  basic: `Audio-Dokus, die älter als ${AUDIO_BASIC_LIBRARY_MIN_AGE_DAYS} Tage sind`,
  full: 'Alle Audio-Dokus',
};

function FeatureValue({ value }: { value: string | boolean }) {
  if (typeof value === 'string') return <>{value}</>;
  return value ? (
    <><Check className="mx-auto h-4 w-4 text-[var(--primary)]" /><span className="sr-only">Enthalten</span></>
  ) : (
    <><Minus className="mx-auto h-4 w-4" /><span className="sr-only">Nicht enthalten</span></>
  );
}

export type PlanComparisonProps = {
  currentPlan?: SubscriptionPlan;
  plans: Partial<Record<SubscriptionPlan, BillingPlanResource>>;
  renderAction: (plan: SubscriptionPlan, period: BillingSubscriptionPlanPeriod) => React.ReactNode;
};

export default function PlanComparisonTable({ currentPlan, plans, renderAction }: PlanComparisonProps) {
  const [period, setPeriod] = useState<BillingSubscriptionPlanPeriod>('month');
  const reducedMotion = useReducedMotion();
  const hasAnnual = Object.values(plans).some(plan => plan?.hasBaseFee && priceForPeriod(plan, 'annual'));
  const selectedPeriod = hasAnnual ? period : 'month';

  return (
    <div className="talea-plan-comparison space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 className="text-3xl font-semibold text-[var(--talea-text-primary)]" style={{ fontFamily: 'var(--talea-font-display)' }}>Welcher Plan passt zu euch?</h3>
          <p className="mt-2 max-w-md text-[16px] leading-snug text-[var(--talea-text-secondary)]">Jedes Buch im Regal ist eine neue Geschichte, jeden Monat.</p>
        </div>
        {hasAnnual && (
          <div className="inline-flex rounded-full border border-[var(--talea-border-light)] bg-[var(--talea-surface-inset)] p-1" role="group" aria-label="Abrechnungszeitraum">
            {(['month', 'annual'] as const).map(option => (
              <button key={option} type="button" aria-pressed={selectedPeriod === option} onClick={() => setPeriod(option)} className={`relative min-h-11 rounded-full px-5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${selectedPeriod === option ? 'text-[var(--talea-text-primary)]' : 'text-[var(--talea-text-secondary)]'}`}>
                {selectedPeriod === option && <motion.span layoutId="billing-period" transition={{ duration: reducedMotion ? 0 : 0.2 }} className="absolute inset-0 rounded-full bg-[var(--talea-surface-primary)] shadow-sm" />}
                <span className="relative">{option === 'month' ? 'Monatlich' : 'Jährlich'}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 text-[15px] leading-6 text-[var(--talea-text-secondary)]" aria-live="polite">
        <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--primary)]" />
        {selectedPeriod === 'month' ? 'Monatlich abgerechnet. Jederzeit zum Ende des laufenden Monatszeitraums kündbar.' : 'Einmal jährlich abgerechnet. Kündigung zum Ende des bezahlten Jahres möglich.'}
      </p>

      <div className="talea-plan-grid">
        {PLAN_ORDER.map((plan, index) => {
          const recommended = plan === RECOMMENDED_PLAN;
          const price = priceForPeriod(plans[plan], selectedPeriod);
          const monthly = priceForPeriod(plans[plan], 'month');
          const annualMonthly = plans[plan]?.annualMonthlyFee;
          const monthlyPrice = annualMonthly && annualMonthly.amount > 0 ? annualMonthly : null;
          // Counted from the two prices Clerk really charges, never from a slogan.
          const monthsSaved = selectedPeriod === 'annual' && price && monthly ? Math.floor((monthly.amount * 12 - price.amount) / monthly.amount) : 0;
          const profiles = PLAN_PROFILE_LIMITS[plan];
          const tag = currentPlan === plan ? 'Euer Plan' : recommended ? 'Für die ganze Familie' : null;
          return (
            <motion.section key={plan} aria-label={`Plan ${PLAN_TITLES[plan]}`} data-cloth={PLAN_CLOTH[plan]} data-pick={(currentPlan ? currentPlan === plan : recommended) || undefined} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: reducedMotion ? 0 : index * 0.04 }} className="sub-plan">
              {tag ? <span className="sub-tag">{tag}</span> : null}
              <div className="sub-wall"><PlanShelf books={PLAN_QUOTAS[plan].stories} /></div>
              <div className="sub-head">
                <h4>{PLAN_TITLES[plan]}</h4>
                <div aria-live="polite">
                  <p className="sub-price">
                    <b>{plan === 'free' ? 'Kostenlos' : price ? formatBillingMoney(price) : '—'}</b>
                    <span>{plan === 'free' ? '' : price ? selectedPeriod === 'annual' ? 'im Jahr' : 'im Monat' : selectedPeriod === 'annual' && plans[plan] ? 'Jahresabo nicht verfügbar' : 'Zurzeit nicht buchbar'}</span>
                  </p>
                  {plan !== 'free' && selectedPeriod === 'annual' && price && monthlyPrice && (
                    <p className="sub-plan-note">Entspricht {formatBillingMoney(monthlyPrice)} im Monat{monthsSaved > 0 ? `, ${monthsSaved === 1 ? 'ein Monatsbeitrag' : `${monthsSaved} Monatsbeiträge`} gespart` : ''}</p>
                  )}
                </div>
              </div>
              <div className="sub-plan-body">
                <ul className="sub-gets">
                  <li><NavIcon name="stories" active /><span><b>{PLAN_QUOTAS[plan].stories}</b> {PLAN_QUOTAS[plan].stories === 1 ? 'Geschichte' : 'Geschichten'} im Monat</span></li>
                  <li><NavIcon name="dokus" active /><span><b>{PLAN_QUOTAS[plan].dokus}</b> {PLAN_QUOTAS[plan].dokus === 1 ? 'Doku' : 'Dokus'} im Monat</span></li>
                  <li><Headphones aria-hidden /><span>{AUDIO_WORDS[PLAN_AUDIO_LIBRARY_ACCESS[plan]]}</span></li>
                  <li><NavIcon name="avatars" active /><span>{profiles} {profiles === 1 ? 'Kinderprofil' : 'Kinderprofile'}</span></li>
                  <li><NavIcon name="tavi" active /><span>{PLAN_TAVI_MESSAGES[plan]} Nachrichten an Tavi</span></li>
                </ul>
                <p className="sub-plan-note mb-4">
                  {plan === 'free'
                    ? `Zum Einstieg: ${FREE_TRIAL_QUOTAS.stories} Geschichten und ${FREE_TRIAL_QUOTAS.dokus} Dokus in ${FREE_TRIAL_DAYS} Tagen. Danach gilt die Monatsmenge.`
                    : `Je höchstens ${PLAN_DAILY_LIMITS[plan].stories} am Tag.`}
                </p>
                <div className="mt-auto">{renderAction(plan, selectedPeriod)}</div>
              </div>
            </motion.section>
          );
        })}
      </div>

      <p className="text-[15px] leading-6 text-[var(--talea-text-secondary)]">Die Mengen gelten für alle Kinderprofile zusammen und auch beim Jahresabo je Monat. Nur eine fertige Geschichte oder Doku kostet eine Münze.</p>

      <details className="group border-y border-[var(--talea-border-light)]">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-semibold text-[var(--talea-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]">Alle Leistungen im Detail vergleichen<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" /></summary>
        <div className="relative overflow-x-auto pb-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]" tabIndex={0} role="region" aria-label="Vergleich aller Leistungen, horizontal scrollbar">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption className="sr-only">Leistungen und Kontingente der Talea-Abos</caption>
            <thead>
              <tr className="border-b border-[var(--talea-border-light)]">
                <th scope="col" className="p-3 text-left">Leistung</th>
                {PLAN_ORDER.map(plan => (
                  <th key={plan} scope="col" className={`p-3 text-center ${plan === RECOMMENDED_PLAN ? 'bg-[var(--talea-surface-inset)]' : ''}`}>{PLAN_TITLES[plan]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLAN_FEATURE_ROWS.map(row => (
                <tr key={row.label} className="border-b border-[var(--talea-border-light)] last:border-0">
                  <th scope="row" className="max-w-64 p-3 text-left font-medium">
                    {row.label}
                    {row.hint && <span className="mt-1 block text-xs font-normal text-[var(--talea-text-secondary)]">{row.hint}</span>}
                  </th>
                  {PLAN_ORDER.map(plan => (
                    <td key={plan} className={`p-3 text-center ${plan === RECOMMENDED_PLAN ? 'bg-[var(--talea-surface-inset)]' : ''}`}>
                      <FeatureValue value={row.values[plan]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
