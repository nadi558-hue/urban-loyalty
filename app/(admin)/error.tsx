'use client'

import { useEffect } from 'react'
import { Warning2, Refresh } from 'iconsax-reactjs'

/**
 * Route-group error boundary for the admin/kiosk screens (reception kiosk,
 * members, rewards, redemptions, happy-hour, rules, shares).
 *
 * Mirrors app/(member)/error.tsx — see that file for why this exists at all.
 * The kiosk tablet in particular is the one screen left open unattended at
 * reception; a blank unstyled crash there is easy to miss until a member is
 * standing at the desk with nothing to scan.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Admin route error:', error)
  }, [error])

  return (
    <main
      dir="rtl"
      className="max-w-2xl mx-auto px-4"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '32px 24px',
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
        משהו השתבש במסך הזה
      </p>
      <p style={{
        fontSize: 14.5, color: '#8B7A6C', lineHeight: 1.6, marginBottom: 28,
        fontFamily: 'var(--font-assistant,sans-serif)', maxWidth: 360,
      }}>
        זה לרוב זמני. נסו שוב — אם זה חוזר בקיוסק, כדאי לרענן את הטאבלט
        או לפנות לתמיכה.
      </p>

      <button
        onClick={() => reset()}
        className="clay-btn"
        style={{
          width: '100%', maxWidth: 260, padding: '14px 0',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          fontSize: 15, fontWeight: 800, cursor: 'pointer',
          fontFamily: 'var(--font-assistant,sans-serif)',
        }}
      >
        <Refresh size={19} variant="Bold" color="#3B2E27" />
        נסו שוב
      </button>
    </main>
  )
}
