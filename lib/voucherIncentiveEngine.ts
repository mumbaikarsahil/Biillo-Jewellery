import { addMonths, differenceInMonths, isBefore } from 'date-fns';

export interface Slab {
  min: number;
  max: number | null;
  rate: number;
}

export interface IncentiveConfig {
  l1_min_vouchers: number;      // default 200
  l1_exec_rate: number;         // default 22.50
  buddy_rate: number;           // default 20.00
  buddy_cap_vouchers: number;   // default 200
  l2_duration_months: number;   // default 6
  l2_min_vouchers: number;      // default 200
  l2_rate: number;              // default 22.50
  l3_slabs: Slab[];
}

export interface IncentiveProfile {
  user_id: string;
  joining_date: string;
  current_level: 'level_1_probation' | 'level_2_growth' | 'level_3_senior';
  current_cycle_start: string;
  buddy_trainer_id: string | null;
  buddy_disconnected: boolean;
  is_eligible: boolean;
}

/**
 * Returns exact 1-calendar-month window (handles Feb, leap years, 30/31-day months).
 * e.g., Jan 31 -> Feb 28 (or Feb 29 in leap year); Mar 15 -> Apr 14.
 */
export function getCalendarMonthWindow(cycleStartDate: string | Date) {
  const start = new Date(cycleStartDate);
  const nextMonthSameDay = addMonths(start, 1);
  const end = new Date(nextMonthSameDay.getTime() - 1); // 1ms before next cycle starts
  return { start, end, nextCycleStart: nextMonthSameDay };
}

/**
 * Evaluates a Sales Executive's paid voucher count for the active period.
 * Returns self incentive, buddy payout, and whether to upgrade level or reset cycle.
 */
export function evaluateExecutiveIncentive(
  profile: IncentiveProfile,
  paidVouchersCount: number,
  config: IncentiveConfig,
  evaluationDate: Date = new Date()
) {
  if (!profile.is_eligible) {
    return {
      selfIncentive: 0,
      buddyIncentive: 0,
      appliedRate: 0,
      nextLevel: profile.current_level,
      disconnectBuddy: false,
      resetCycle: false,
    };
  }

  // LEVEL 1: Probation / Buddy Phase
  if (profile.current_level === 'level_1_probation') {
    if (paidVouchersCount < config.l1_min_vouchers) {
      // Failed to hit 200 in the calendar month -> reset to 0, Buddy gets ₹0
      const { end } = getCalendarMonthWindow(profile.current_cycle_start);
      return {
        selfIncentive: 0,
        buddyIncentive: 0,
        appliedRate: 0,
        nextLevel: 'level_1_probation' as const,
        disconnectBuddy: false,
        resetCycle: isBefore(end, evaluationDate),
      };
    }

    // Hit 200+ (e.g., 300): Buddy gets 200 * ₹20 & disconnects; Exec gets (300 - 200) * ₹22.50 & upgrades to Level 2
    const buddyEligible = !profile.buddy_disconnected && !!profile.buddy_trainer_id;
    const buddyIncentive = buddyEligible ? config.buddy_cap_vouchers * config.buddy_rate : 0;
    const execEligibleVouchers = Math.max(0, paidVouchersCount - config.l1_min_vouchers);
    const selfIncentive = execEligibleVouchers * config.l1_exec_rate;

    return {
      selfIncentive,
      buddyIncentive,
      appliedRate: execEligibleVouchers > 0 ? config.l1_exec_rate : 0,
      nextLevel: 'level_2_growth' as const,
      disconnectBuddy: buddyEligible,
      resetCycle: false,
    };
  }

  // Auto-check if executive has crossed 6 months tenure -> upgrade to Level 3
  const monthsEmployed = differenceInMonths(evaluationDate, new Date(profile.joining_date));
  const effectiveLevel =
    profile.current_level === 'level_2_growth' && monthsEmployed >= config.l2_duration_months
      ? 'level_3_senior'
      : profile.current_level;

  // LEVEL 2: Months 2 to 6 (Inflated Rate)
  if (effectiveLevel === 'level_2_growth') {
    const qualified = paidVouchersCount >= config.l2_min_vouchers;
    return {
      selfIncentive: qualified ? paidVouchersCount * config.l2_rate : 0,
      buddyIncentive: 0,
      appliedRate: qualified ? config.l2_rate : 0,
      nextLevel: 'level_2_growth' as const,
      disconnectBuddy: false,
      resetCycle: false,
    };
  }

  // LEVEL 3: 6+ Months (Standard Editable Slabs)
  const matchedSlab = config.l3_slabs.find(
    (s) => paidVouchersCount >= s.min && (s.max === null || paidVouchersCount <= s.max)
  );
  const rate = matchedSlab?.rate ?? 0;

  return {
    selfIncentive: paidVouchersCount * rate,
    buddyIncentive: 0,
    appliedRate: rate,
    nextLevel: 'level_3_senior' as const,
    disconnectBuddy: false,
    resetCycle: false,
  };
}