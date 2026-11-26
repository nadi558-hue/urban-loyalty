import Link from 'next/link'
import { ArrowLeft2 } from 'iconsax-reactjs'
import { STAMPS, type PunchCard as Card } from '@/lib/punch-card'
import CountUp from '@/components/CountUp'

// Stamp choreography (keyframes live in globals.css under "Punch card").
// Filled stamps press in one at a time, then the empty slots fade up behind
// them, then the gift. Tight enough that a full card is done in about 1.5s.
const FIRST_MS = 150
const STEP_MS = 110

function delayFor(n: number, filled: number): number {
  if (n <= filled) return FIRST_MS + (n - 1) * STEP_MS
  // Empty slots follow the last pressed stamp, faster — they're scenery.
  return FIRST_MS + filled * STEP_MS + (n - filled - 1) * 40
}

/**
 * The home screen's main card: how far the member is from her next reward.
 *
 * It replaced the gold "זמין למימוש" card, which showed the balance as a bare
 * number under the tier gauge's own number — two coin figures, neither saying
 * how close a reward was. The distance is now the largest thing on the card,
 * placed above the fold, with the balance and the redeem link folded in so
 * there is one coin number per meaning rather than two that look alike.
 */
export default function PunchCard({ card, balance }: { card: Card; balance: number }) {
  const { filled, next, affordable } = card
  const stamps = Array.from({ length: STAMPS }, (_, i) => i + 1)

  return (
    <div style={{ padding: '18px 16px 0' }}>
      <div data-tour="balance" className="clay" style={{ padding: '20px 18px 18px' }}>

        {/* Headline: the distance, big — this is the card's whole point */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            {next ? (
              <>
                <p style={{ fontSize: 13, color: '#6F6158', fontFamily: 'var(--font-assistant,sans-serif)', marginBottom: 2 }}>
                  עד הפרס הבא
                </p>
                <p style={{ fontFamily: 'var(--font-frank,serif)', lineHeight: 1.05, color: '#3B2E27' }}>
                  <span style={{ fontSize: 44, fontWeight: 900 }}><CountUp value={next.remaining} /></span>
                  <span style={{ fontSize: 20, fontWeight: 700, marginRight: 6 }}>
                    {next.remaining === 1 ? 'שיעור' : 'שיעורים'}
                  </span>
                </p>
                <p style={{ fontSize: 14.5, fontWeight: 700, color: '#7A4E31', marginTop: 4, fontFamily: 'var(--font-assistant,sans-serif)' }}>
                  {next.name}
                </p>
              </>
            ) : (
              <p style={{ fontFamily: 'var(--font-frank,serif)', fontSize: 24, fontWeight: 900, color: '#3B2E27', lineHeight: 1.2 }}>
                אספת מספיק לכל הפרסים
              </p>
            )}
          </div>

          {/* Balance + redeem, folded in from the old gold card */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
            <p style={{ fontSize: 12.5, color: '#6F6158', fontFamily: 'var(--font-assistant,sans-serif)', textAlign: 'left' }}>
              יש לך <strong style={{ fontFamily: 'var(--font-frank,serif)', fontSize: 17, color: '#3B2E27' }}>{balance}</strong> UC
            </p>
            <Link href="/rewards" style={{
              background: '#3B2E27', borderRadius: 999, padding: '9px 16px', minHeight: 40,
              display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none',
            }}>
              <span style={{ fontFamily: 'var(--font-assistant,sans-serif)', fontSize: 14, fontWeight: 700, color: '#DBB89C' }}>מימוש</span>
              <ArrowLeft2 size={15} variant="Linear" color="#DBB89C" />
            </Link>
          </div>
        </div>

        {/* Stamps */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          rowGap: 12, columnGap: 8, justifyItems: 'center', marginTop: 18,
        }}
          role="img"
          aria-label={next ? `${filled} מתוך ${STAMPS} חותמות עד ${next.name}` : 'הכרטיסייה מלאה'}>
          {stamps.map(n => {
            const isReward = n === STAMPS
            const done = n <= filled
            const newest = done && n === filled
            const delay = delayFor(n, filled)
            if (isReward) {
              return (
                <div key={n} aria-hidden
                  className={newest ? 'stamp-newest' : 'stamp-gift'}
                  // Two animations on the gift (fade in, then sway forever):
                  // one inline delay would apply to both, so give each its own.
                  style={{
                    animationDelay: newest ? `${delay}ms` : `${delay}ms, ${delay + 1600}ms`,
                  width: 52, height: 52, borderRadius: '50%', boxSizing: 'border-box',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: done ? '#A66B43' : '#F6E9DC',
                  border: done ? 'none' : '2px solid #A66B43',
                  boxShadow: done ? '0 0 0 4px rgba(166,107,67,0.2)' : 'none',
                }}>
                  {done ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FBF6F2" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  ) : (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#7A4E31" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3.5" y="8.5" width="17" height="4" rx="1" />
                      <path d="M5 12.5v7.5h14v-7.5" /><path d="M12 8.5v11.5" />
                      <path d="M12 8.5c-1.6-3.6-5.6-3.9-5.6-1.4 0 1.7 2.8 1.4 5.6 1.4zM12 8.5c1.6-3.6 5.6-3.9 5.6-1.4 0 1.7-2.8 1.4-5.6 1.4z" />
                    </svg>
                  )}
                </div>
              )
            }
            return done ? (
              <div key={n} aria-hidden className={newest ? 'stamp-newest' : 'stamp-filled'} style={{
                animationDelay: `${delay}ms`,
                width: 52, height: 52, borderRadius: '50%', background: '#C0906F',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'inset 0 -3px 0 rgba(59,46,39,0.18)',
              }}>
                <span style={{ fontFamily: 'var(--font-frank,serif)', fontWeight: 900, fontSize: 21, color: '#FBF6F2' }}>U</span>
              </div>
            ) : (
              <div key={n} aria-hidden className="stamp-empty" style={{
                animationDelay: `${delay}ms`,
                width: 52, height: 52, borderRadius: '50%', boxSizing: 'border-box',
                border: '1.5px dashed rgba(122,107,96,0.6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#6F6158', fontFamily: 'var(--font-assistant,sans-serif)' }}>{n}</span>
              </div>
            )
          })}
        </div>

        <p style={{ fontSize: 12, color: '#6F6158', marginTop: 14, fontFamily: 'var(--font-assistant,sans-serif)', lineHeight: 1.5 }}>
          {affordable && next
            ? <>כבר אפשר לממש: <strong style={{ color: '#7A4E31' }}>{affordable.name}</strong> · </>
            : null}
          כל חותמת = שיעור · בונוסים ממלאים כמה בבת אחת
        </p>
      </div>
    </div>
  )
}
