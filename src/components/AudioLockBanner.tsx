import { useEffect, useState } from 'react'
import type { T } from '../i18n'
import { isAudioLocked, subscribeAudioState, unlockAudio } from '../notifications/chime'

/** True until the browser lets the page make sound; updates when that changes. */
export function useAudioLocked(): boolean {
  const [locked, setLocked] = useState(() => isAudioLocked())
  useEffect(() => {
    const sync = () => setLocked(isAudioLocked())
    sync()
    return subscribeAudioState(sync)
  }, [])
  return locked
}

type Props = { t: T; visible: boolean }

/**
 * Browsers refuse sound until the person touches the page once. This bar stays
 * on top until they do, so a silent dashboard is never a surprise.
 */
export function AudioLockBanner({ t, visible }: Props) {
  if (!visible) return null
  return (
    <div
      dir={t.dir}
      role="alert"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto flex w-fit max-w-full items-center gap-2 rounded-full bg-gold-500 py-1.5 ps-4 pe-1.5 text-xs font-extrabold text-stone-900 shadow-lift sm:text-sm"
    >
      <span className="min-w-0">{t.notifications.soundLocked}</span>
      <button
        type="button"
        onClick={() => unlockAudio()}
        className="shrink-0 rounded-full bg-stone-900 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {t.notifications.soundLockedAction}
      </button>
    </div>
  )
}
