import { cache } from 'react'
import { createServiceClient } from '@/lib/supabase'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { grantWelcomeBonus } from '@/lib/bonuses'
import { attachReferrer } from '@/lib/referrals'
import { isAdminPhone } from '@/lib/admin'

export type Member = {
  id: string
  name: string
  phone: string
  tier: 'silver' | 'gold' | 'platinum'
  total_coins: number
  lifetime_coins: number
  preferred_branch: string | null
  referral_code: string
  birth_date: string | null
  created_at: string
  current_streak: number
  longest_streak: number
  last_active_date: string | null
  streak_freezes: number
  streak_frozen_on: string | null
  preferred_coach: 'maya' | 'sara' | 'idan'
  gender: 'female' | 'male' | 'unspecified'
  qualifying_coins: number
  tier_reviewed_at: string | null
  // Read on every member page to decide whether the joining bonus still needs
  // granting, so it belongs on the type rather than being cast in at the call.
  welcome_bonus_given: boolean
}

/** True when a real Supabase project is wired up, as opposed to local demo mode. */
export function supabaseConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return Boolean(key) && !key!.includes('placeholder')
}

/**
 * Does the signed-in phone belong to an actual member?
 *
 * Supabase will send an OTP to any phone number, so passing the login says
 * nothing about membership. Without this check the screens fall through to
 * DEMO_MEMBER and show a stranger a fabricated profile — someone else's name
 * and balance. Cheap on purpose: it selects one column and runs from the
 * member layout on every page.
 *
 * 'demo' means Supabase isn't configured at all, which is the only case where
 * DEMO_MEMBER is the right answer.
 */
// 'admin-only' is a phone on the ADMIN_PHONES allow-list with no member row —
// staff who run the studio but never bought a plan through Arbox. They still
// need somewhere to land instead of the same wall a stranger's phone hits.
export type MemberStatus = 'demo' | 'member' | 'not-a-member' | 'admin-only' | 'signed-out'

/**
 * One authenticated member lookup per request, shared by everything that needs
 * it.
 *
 * The member layout gated every screen with getMemberStatus() while the screen
 * itself called getCurrentMember(), and each ran its own auth.getUser() plus
 * its own members query. Four sequential Supabase round trips, two of them
 * asking the same question twice, all of them before the layout could render a
 * single byte — measured at ~160ms each, which is most of the ~2s a member
 * waited on a blank screen before anything appeared.
 *
 * react/cache dedupes for the lifetime of one request, so the layout's gate and
 * the page's data now cost one auth call and one row read between them. It is
 * per-request, not a cross-request cache: two members are never served each
 * other's row.
 */
type MemberLoad =
  | { kind: 'demo' }
  | { kind: 'signed-out' }
  | { kind: 'error' }
  | { kind: 'no-row'; phone: string }
  | { kind: 'row'; member: Member }

const loadMember = cache(async (): Promise<MemberLoad> => {
  if (!supabaseConfigured()) return { kind: 'demo' }
  try {
    const authClient = await createSupabaseServerClient()
    const { data: { user } } = await authClient.auth.getUser()
    if (!user?.phone) return { kind: 'signed-out' }

    const db = createServiceClient()
    const { data } = await db.from('members')
      .select('*')  // '*' rather than a column list: a member row is small, and
                    // naming columns means any not-yet-run migration fails the
                    // query and silently drops every member to DEMO_MEMBER.
      .eq('phone', user.phone)
      .maybeSingle()

    return data ? { kind: 'row', member: data as Member } : { kind: 'no-row', phone: user.phone }
  } catch {
    return { kind: 'error' }
  }
})

export async function getMemberStatus(): Promise<MemberStatus> {
  const load = await loadMember()
  switch (load.kind) {
    case 'demo': return 'demo'
    case 'signed-out': return 'signed-out'
    // A lookup failure must not lock a real member out — the pages below
    // handle a missing member on their own.
    case 'error': return 'member'
    case 'row': return 'member'
    case 'no-row': return isAdminPhone(load.phone) ? 'admin-only' : 'not-a-member'
  }
}

// Demo fallback — used locally when Supabase isn't configured, so every
// screen shows the SAME person instead of drifting mock data.
export const DEMO_MEMBER: Member = {
  id: 'demo',
  name: 'מאיה לוי',
  phone: '050-1234567',
  tier: 'silver',
  total_coins: 47,
  lifetime_coins: 147,
  preferred_branch: 'סוקולוב',
  referral_code: 'URBAN6',
  birth_date: null,
  current_streak: 0,
  longest_streak: 0,
  last_active_date: null,
  streak_freezes: 0,
  streak_frozen_on: null,
  preferred_coach: 'maya',
  gender: 'unspecified',
  qualifying_coins: 147,
  tier_reviewed_at: null,
  // Demo mode never writes, so the joining bonus must read as already settled.
  welcome_bonus_given: true,
  created_at: '2026-01-15T00:00:00.000Z',
}

// Fetch the currently logged-in member. Returns null when Supabase isn't
// configured (local demo) so callers can fall back to DEMO_MEMBER.
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const load = await loadMember()
  if (load.kind !== 'row') return null
  const member = load.member

  try {
    // If they arrived through a friend's /join link, record who invited them.
    // Returns without touching the network when there's no referral cookie.
    await attachReferrer(member.id)

    // First time this member opens the app — grant the joining bonus and
    // reflect it right away, so the balance on screen already includes it.
    //
    // Gated on the flag we already have in hand. grantWelcomeBonus used to run
    // on every single page load: for the ~99% of loads by a member who was paid
    // long ago it spent a COUNT on point_ledger and then a pointless UPDATE
    // writing welcome_bonus_given=true over a row where it was already true —
    // a wasted write on every page view, which is also why members.updated_at
    // kept moving for people who had done nothing. Skipping it here changes no
    // outcome: with the flag already true, the claim inside it matches no row
    // and returns null anyway.
    if (!member.welcome_bonus_given) {
      const welcome = await grantWelcomeBonus(member.id)
      if (welcome) {
        return {
          ...member,
          total_coins: member.total_coins + welcome,
          lifetime_coins: member.lifetime_coins + welcome,
        }
      }
    }
    return member
  } catch {
    // Attribution and bonuses are best-effort; a member row we already hold is
    // still the right answer. Returning null here would have shown the signed-in
    // member someone else's demo profile.
    return member
  }
})

const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

export function memberSinceLabel(iso: string): string {
  const d = new Date(iso)
  return `${HE_MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function memberIdLabel(m: Member): string {
  // Short, stable display id derived from the member's UUID/referral.
  const base = m.id === 'demo' ? '2847' : m.id.replace(/\D/g, '').slice(0, 4).padStart(4, '0')
  return `URB-${base}`
}
