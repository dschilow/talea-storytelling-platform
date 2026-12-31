import type { BillingPlanResource } from '@clerk/shared/types';
import { ArrowRight } from 'lucide-react';

import { priceForPeriod, useBookablePlans } from '../../components/subscription/billingPlans';
import PlanComparisonTable from '../../components/subscription/PlanComparisonTable';
import { PLAN_ORDER, PLAN_PRICES, PLAN_TITLES, RECOMMENDED_PLAN, type SubscriptionPlan } from '../../constants/planCatalog';

type Plans = Partial<Record<SubscriptionPlan, BillingPlanResource>>;

const money = (value: number) => ({ amount: Math.round(value * 100), amountFormatted: value.toFixed(2), currency: 'EUR', currencySymbol: '€' });

// Only for a build without Clerk (local development) or while Clerk does not
// answer: the real offer always comes from Clerk Billing, which is what
// families are charged.
const CATALOG = Object.fromEntries(PLAN_ORDER.map((plan) => {
  const { monthly, yearly } = PLAN_PRICES[plan];
  return [plan, {
    hasBaseFee: monthly > 0, fee: money(monthly), annualFee: money(yearly ?? 0), annualMonthlyFee: money(yearly ? yearly / 12 : 0),
  } as unknown as BillingPlanResource];
})) as Plans;

const Shelves = ({ plans, onStart }: { plans: Plans; onStart: () => void }) => (
  <PlanComparisonTable
    plans={plans}
    renderAction={(plan) => (
      <button type="button" onClick={onStart} className="lp-plan-key" data-main={plan === RECOMMENDED_PLAN || undefined} aria-label={plan === 'free' ? undefined : `Konto anlegen, Plan ${PLAN_TITLES[plan]}`}>
        {plan === 'free' ? 'Kostenlos anfangen' : 'Konto anlegen'}<ArrowRight aria-hidden />
      </button>
    )}
  />
);

/** Prices exactly as Clerk Billing will charge them, so the start page and the checkout never disagree. */
function LiveShelves({ onStart }: { onStart: () => void }) {
  const { catalog, plans } = useBookablePlans();
  if (catalog.isLoading) return <div className="lp-shelves-wait" role="status"><span className="sr-only">Preise werden geladen</span></div>;
  const known = PLAN_ORDER.some((plan) => priceForPeriod(plans[plan], 'month'));
  return <Shelves plans={known ? plans : CATALOG} onStart={onStart} />;
}

export default function LandingPrices({ live, onStart }: { live: boolean; onStart: () => void }) {
  return live ? <LiveShelves onStart={onStart} /> : <Shelves plans={CATALOG} onStart={onStart} />;
}
