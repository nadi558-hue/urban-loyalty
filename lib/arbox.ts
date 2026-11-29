// ─── Arbox API client ──────────────────────────────────────────────────────
// Verified against the live API + OpenAPI spec (arboxserver.arboxapp.com/docs/api):
//   • Base URL : https://arboxserver.arboxapp.com/api/public
//   • Auth     : header `api-key: <key>`
//   • Envelope : { statusCode, data, extra }
//   • Reports  : GET /v3/reports/{reportName}?fromDate=&toDate=&limit=&page=
//   • Attendance = bookingsReport rows where check_in === "Yes"
//   • Late cancels = lateCancellationReport
// Studio is in Israel (UTC+3 / IDT in summer) — class times are local.

const ARBOX_API_URL = process.env.ARBOX_API_URL || 'https://arboxserver.arboxapp.com/api/public'
const IL_OFFSET = '+03:00' // IDT (summer). TODO: handle winter (+02:00) if needed.

// True only when a real key is present — until then the check-in flow stays in
// immediate-award mode so the live QR feature keeps working.
export function arboxConfigured(): boolean {
  const k = process.env.ARBOX_API_KEY
  return !!k && k !== 'your_arbox_api_key' && k.length > 8
}

async function arboxFetch<T = unknown>(path: string, params?: Record<string, string>): Promise<T[]> {
  const url = new URL(`${ARBOX_API_URL}${path}`)
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))

  const res = await fetch(url.toString(), {
    headers: { 'api-key': process.env.ARBOX_API_KEY ?? '', 'Content-Type': 'application/json' },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body || (typeof body === 'object' && 'error' in body && body.error)) {
    throw new Error(`Arbox API error ${res.status}: ${JSON.stringify(body)?.slice(0, 300)}`)
  }
  const data = (body as { data?: T[] }).data
  return Array.isArray(data) ? data : []
}

// Fetch all pages of a report/list endpoint (Arbox caps at 500/page).
async function arboxFetchAll<T = unknown>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const perPage = 500
  const out: T[] = []
  for (let page = 1; page <= 50; page++) {
    const rows = await arboxFetch<T>(path, { ...params, limit: String(perPage), page: String(page) })
    out.push(...rows)
    if (rows.length < perPage) break
  }
  return out
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// A member attendance/late-cancel event, normalized for cross-verification.
export type ArboxEvent = {
  arbox_checkin_id: string   // stable unique id for idempotency
  arbox_user_id: string      // maps to members.arbox_id
  class_name: string | null
  branch: string | null
  start: string              // ISO datetime of class start
}

// Raw shapes (only the fields we use)
type BookingRow = {
  user_id: number
  date: string        // "2026-07-21"
  time: string        // "07:30"
  class_name: string | null
  location_name: string | null
  schedule_location: string | null
  check_in: 'Yes' | 'No' | string
}
type LateCancelRow = {
  booking_id: number
  membership_user_id: number
  session_name: string | null
  start_time: string  // "2026-07-16 19:00:00"
  location_name: string | null
}

// Attended check-ins in the window (bookings with check_in === "Yes").
export async function getAttendedCheckIns(fromDate: string, toDate: string): Promise<ArboxEvent[]> {
  const rows = await arboxFetch<BookingRow>('/v3/reports/bookingsReport', {
    fromDate, toDate, limit: '500',
  })
  return rows
    .filter((r) => String(r.check_in).toLowerCase() === 'yes')
    .map((r) => ({
      // No booking id in this report → synthesize a stable one per member+session
      arbox_checkin_id: `bk-${r.user_id}-${r.date}-${r.time}`,
      arbox_user_id: String(r.user_id),
      class_name: r.class_name,
      branch: r.location_name ?? r.schedule_location,
      start: `${r.date}T${r.time}:00${IL_OFFSET}`,
    }))
}

// Late cancellations in the window (break the member's streak, no coins).
export async function getLateCancellations(fromDate: string, toDate: string): Promise<ArboxEvent[]> {
  const rows = await arboxFetch<LateCancelRow>('/v3/reports/lateCancellationReport', {
    fromDate, toDate, limit: '500',
  })
  return rows.map((r) => ({
    arbox_checkin_id: `lc-${r.booking_id}`,
    arbox_user_id: String(r.membership_user_id),
    class_name: r.session_name,
    branch: r.location_name,
    start: `${(r.start_time || '').replace(' ', 'T')}${IL_OFFSET}`,
  }))
}

// ─── Member import ─────────────────────────────────────────────────────────
// Club eligibility rule (Nadav, 2026-11-29): active subscription ("plan")
// holders, plus the 100-entry punch card. NOT the shorter punch cards (10,
// 12, 24…), NOT trial/intro classes, NOT one-off items/services.
//
// The 100-card is matched by its session count rather than its name, so a
// renamed or re-priced copy of it (Arbox keeps one product per branch) is
// still recognised. Widening this to the short cards is a change to
// CLUB_PUNCH_CARD_SESSIONS alone.
const CLUB_PUNCH_CARD_SESSIONS = 100

export type ArboxMember = {
  arbox_id: string
  name: string
  phone: string          // normalized to 972XXXXXXXXX
  branch: string | null
  membership_type_name: string
}

type MembershipTypeRow = {
  membership_type_name: string
  type: string
  active: number | boolean
  sessions: number | string | null
}
type ActiveMembershipRow = {
  user_id: number
  full_name: string
  phone: string | null
  membership_type_name: string
  status: string
  location_name: string | null
}

// Intro/trial products can be mis-typed as "plan" in Arbox — exclude by name too.
const INTRO_NAME = /היכרות|ניסיון|נסיון|trial/i
// Active-membership statuses that count as current members
const ACTIVE_STATUSES = new Set(['active', 'activeMemberWithFutureCancel'])

function normalizePhone(raw: string | null | undefined): string {
  const d = (raw ?? '').replace(/\D/g, '')
  if (d.startsWith('972')) return d
  if (d.startsWith('0')) return '972' + d.slice(1)
  return d
}

/** Does this membership type make its holder a club member? Pure, so the rule
 *  can be checked against the live catalogue without importing anyone. */
export function isClubMembershipType(t: MembershipTypeRow): boolean {
  if (INTRO_NAME.test(t.membership_type_name)) return false
  if (t.type === 'plan') return true
  return t.type === 'session' && Number(t.sessions) === CLUB_PUNCH_CARD_SESSIONS
}

// Returns the set of membership-type NAMES that make the holder a club member.
async function planTypeNames(): Promise<Set<string>> {
  const types = await arboxFetchAll<MembershipTypeRow>('/v3/membershipTypes')
  return new Set(types.filter(isClubMembershipType).map((t) => t.membership_type_name))
}

// All active subscription holders, deduped by Arbox user id.
export async function getEligiblePlanMembers(): Promise<ArboxMember[]> {
  const [planNames, memberships] = await Promise.all([
    planTypeNames(),
    arboxFetchAll<ActiveMembershipRow>('/v3/reports/activeMembershipsReport'),
  ])

  const byUser = new Map<string, ArboxMember>()
  for (const r of memberships) {
    if (!ACTIVE_STATUSES.has(r.status)) continue
    if (!planNames.has(r.membership_type_name)) continue     // plans + 100-card; intro excluded
    const phone = normalizePhone(r.phone)
    if (!phone) continue
    const arbox_id = String(r.user_id)
    if (byUser.has(arbox_id)) continue
    byUser.set(arbox_id, {
      arbox_id,
      name: (r.full_name || '').trim() || 'חבר/ה',
      phone,
      branch: r.location_name,
      membership_type_name: r.membership_type_name,
    })
  }
  return [...byUser.values()]
}

// Convenience: window as YYYY-MM-DD strings, clamped to Arbox's limits.
export function reportWindow(since: string): { fromDate: string; toDate: string } {
  const from = new Date(since)
  const to = new Date()
  const maxSpan = 30 * 86_400_000 // reports allow a wider window than /schedule
  if (to.getTime() - from.getTime() > maxSpan) from.setTime(to.getTime() - maxSpan)
  return { fromDate: ymd(from), toDate: ymd(to) }
}
