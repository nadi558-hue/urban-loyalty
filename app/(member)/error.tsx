'use client'

import { useEffect } from 'react'
import { Warning2, Refresh, Home2 } from 'iconsax-reactjs'

/**
 * Route-group error boundary for every member screen (home, qr, history,
 * rewards, profile, …).
 *
 * Without this, an uncaught exception from a server component (a Supabase
 * hiccup, a bad response shape, anything not already caught in lib/*) had
 * nowhere local to land. On a hard load that meant Next's built-in,
 * unstyled fallback — no RTL, no Hebrew, no app background — which on this
 * app's palette reads as a blank grey screen. On a client-side tab switch
 * it's worse: with no boundary to commit into, the router can leave the
 * previous route's DOM in place while the URL still changes, so a tap on
 * "היסטוריה" looked like it silently did nothing.
 *
 * This boundary catches both cases and always renders the same calm,
 * on-brand Hebrew screen with a real way out: retry the failed render, or
 * bail to the home tab.
 */
export default function MemberError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Member route error:', error)
  }, [error])

  return (
    <main
      className="max-w-md mx-auto"
      style={{
        minHeight: '100dvh',
        background: '#F1E9E3',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 24px',
        textAlign: 'center',
      }}
    >
      <div
        className="clay"
        style={{
          width: 84, height: 84, borderRadius: '50%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: 22,
        }}
      >
        <Warning2 size={40} variant="Bulk" color="#C0906F" />
      </div>

      <p style={{
        fontFamily: 'var(--font-frank,serif)', fontSize: 22, fontWeight: 700,
        color: '#3B2E27', marginBottom: 8,
      }}>
        משהו השתבש
      </p>
      <p style={{
        fontSize: 14.5, color: '#8B7A6C', lineHeight: 1.6, marginBottom: 28,
        fontFamily: 'var(--font-assistant,sans-serif)', maxWidth: 280,
      }}>
        לא הצלחנו לטעון את המסך הזה. זה לרוב זמני — נסו שוב, ואם זה חוזר
        נשמח שתדווחו לנו בדלפק.
      </p>

      <button
        onClick={() => reset()}
        className="clay-btn"
        style={{
          width: '100%', maxWidth: 260, padding: '14px 0',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          fontSize: 15, fontWeight: 800, cursor: 'pointer',
          fontFamily: 'var(--font-assistant,sans-serif)', marginBottom: 12,
        }}
      >
        <Refresh size={19} variant="Bold" color="#3B2E27" />
        נסו שוב
      </button>

      <a
        href="/home"
        style={{
          width: '100%', maxWidth: 260, padding: '13px 0',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          fontSize: 14.5, fontWeight: 700, color: '#6F625A', textDecoration: 'none',
          fontFamily: 'var(--font-assistant,sans-serif)',
        }}
      >
        <Home2 size={18} variant="Linear" color="#9C8B7F" />
        חזרה לדף הבית
      </a>
    </main>
  )
}
