export const DEFAULT_AI_DAILY_BUDGET_USD = 5.0;

/**
 * Conservative per-request cost ceiling used for pre-flight budget reservation
 * before calling Gemini (covers system prompt + 4000-char input + 1024 output tokens).
 */
export const DEFAULT_ESTIMATED_CALL_COST_USD = 0.025;

// Conservative per-1M rates aligned with Gemini Flash / Helium upper bound
const CONSERVATIVE_INPUT_RATE_PER_1M = 1.5;
const CONSERVATIVE_OUTPUT_RATE_PER_1M = 7.5;

export interface DailyBudgetCheckResult {
  allowed: boolean;
  dayKey: string;
  budgetUsd: number;
  spentUsd: number;
  remainingUsd: number;
  retryAfterSeconds: number;
}

export function resolveDailyBudgetUsd(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = env.AI_DAILY_BUDGET_USD?.trim();
  if (!raw) return DEFAULT_AI_DAILY_BUDGET_USD;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_AI_DAILY_BUDGET_USD;
  }
  return parsed;
}

export function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function secondsUntilUtcMidnight(nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  const nextMidnight = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(Math.ceil((nextMidnight - nowMs) / 1000), 1);
}

export function calculateTokenSpendUsd(
  inputTokens: number,
  outputTokens: number
): number {
  const safeIn =
    typeof inputTokens === "number" && Number.isFinite(inputTokens) && inputTokens >= 0
      ? inputTokens
      : 0;
  const safeOut =
    typeof outputTokens === "number" && Number.isFinite(outputTokens) && outputTokens >= 0
      ? outputTokens
      : 0;
  return (
    (safeIn / 1_000_000) * CONSERVATIVE_INPUT_RATE_PER_1M +
    (safeOut / 1_000_000) * CONSERVATIVE_OUTPUT_RATE_PER_1M
  );
}

export class DailyAiUsageTracker {
  private readonly spendByDay = new Map<string, number>();

  reserve(options?: {
    estimatedCostUsd?: number;
    budgetUsd?: number;
    now?: number;
  }): DailyBudgetCheckResult {
    const now = options?.now ?? Date.now();
    const dayKey = getUtcDayKey(now);
    const budgetUsd =
      options?.budgetUsd !== undefined
        ? Math.max(options.budgetUsd, 0)
        : DEFAULT_AI_DAILY_BUDGET_USD;
    const estimatedCostUsd =
      options?.estimatedCostUsd ?? DEFAULT_ESTIMATED_CALL_COST_USD;

    const currentSpent = this.spendByDay.get(dayKey) ?? 0;
    if (currentSpent + estimatedCostUsd > budgetUsd) {
      return {
        allowed: false,
        dayKey,
        budgetUsd,
        spentUsd: currentSpent,
        remainingUsd: Math.max(budgetUsd - currentSpent, 0),
        retryAfterSeconds: secondsUntilUtcMidnight(now),
      };
    }

    const nextSpent = currentSpent + estimatedCostUsd;
    this.spendByDay.set(dayKey, nextSpent);

    return {
      allowed: true,
      dayKey,
      budgetUsd,
      spentUsd: nextSpent,
      remainingUsd: Math.max(budgetUsd - nextSpent, 0),
      retryAfterSeconds: 0,
    };
  }

  reconcile(options: {
    dayKey: string;
    reservedUsd: number;
    actualUsd: number;
  }): void {
    const current = this.spendByDay.get(options.dayKey) ?? 0;
    const adjusted = Math.max(current - options.reservedUsd + options.actualUsd, 0);
    this.spendByDay.set(options.dayKey, adjusted);
  }

  getSpentForDay(now: number = Date.now()): number {
    return this.spendByDay.get(getUtcDayKey(now)) ?? 0;
  }

  reset(): void {
    this.spendByDay.clear();
  }
}

export const aiDailyUsageTracker = new DailyAiUsageTracker();
