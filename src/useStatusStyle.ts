import { useMemo } from 'react'
import { brandSwatchIsSafe, statusStyleFor, type StatusStyle } from './statusTone'
import type { LiveOrderStatus } from './types'

/** Reads the tenant's brand swatch once, exactly as index.css writes it. */
export function readBrandSwatch(): string | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  return getComputedStyle(document.documentElement).getPropertyValue('--c-brand-600') || null
}

/**
 * Resolves a status to its colours, following the rule documented at the top of
 * statusTone.ts: fixed error red always, the tenant palette only when the brand
 * swatch is safe to carry a status meaning.
 */
export function useStatusStyle(): (status: LiveOrderStatus) => StatusStyle {
  return useMemo(() => {
    const brandSafe = brandSwatchIsSafe(readBrandSwatch())
    return (status: LiveOrderStatus) => statusStyleFor(status, brandSafe)
  }, [])
}
