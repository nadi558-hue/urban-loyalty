import { tierMeets } from '@/lib/points'

/**
 * The punch card on the home screen: ten stamps toward the next reward.
 *
 * The home screen showed two coin numbers — lifetime "status" coins over the
 * tier gauge and the spendable balance under it — and neither answered the
 * only question a member has: how far am I from getting something? This turns
 * the balance into that answer.
 *
 * A stamp is one UC, which is one class (bonuses fill several at once). The
 * card always shows the ten coins that END at the next reward, so a new member
 * — welcome bonus 20, cheapest reward 30 — sees exactly one empty card.
 *
 * Pure on purpose: no I/O, so the arithmetic can be tested on its own.
 */

export const STAMPS = 10

export type CardReward = {
  name: string
  cost_coins: number
  min_tier: string | null
  active: boolean
}

export type PunchCard = {
  /** Stamps filled on this card, 0–10. */
  filled: number
  /** The reward the card leads to, or null when nothing is left to aim for. */
  next: { name: string; cost: number; remaining: number } | null
  /** Cheapest reward the member can already afford, if any. */
  affordable: { name: string; cost: number } | null
}

export function punchCard(balance: number, tier: string, rewards: CardReward[]): PunchCard {
  const eligible = rewards
    .filter(r => r.active && tierMeets(tier, r.min_tier ?? 'silver'))
    .sort((a, b) => a.cost_coins - b.cost_coins)

  const upcoming = eligible.find(r => r.cost_coins > balance) ?? null
  const reachable = eligible.filter(r => r.cost_coins <= balance)
  const affordable = reachable.length
    ? { name: reachable[0].name, cost: reachable[0].cost_coins }
    : null

  if (!upcoming) {
    return { filled: STAMPS, next: null, affordable }
  }

  // The card covers the ten coins before the reward. A member further away
  // than that sees an empty card and the true distance in words — the card
  // never pretends a 110-coin gap is ten stamps.
  const start = upcoming.cost_coins - STAMPS
  const filled = Math.max(0, Math.min(STAMPS, balance - start))

  return {
    filled,
    next: { name: upcoming.name, cost: upcoming.cost_coins, remaining: upcoming.cost_coins - balance },
    affordable,
  }
}
