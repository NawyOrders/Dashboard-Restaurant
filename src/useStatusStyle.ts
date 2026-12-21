import { STATUS_STYLE, type StatusStyle } from './statusTone'
import type { LiveOrderStatus } from './types'

/**
 * The one way a component reads what a status looks like.
 *
 * The static map in `statusTone.ts` is the single source of what each status
 * looks like; this hook is the only door to it, so a caller never reaches into
 * the map itself and a future change to how a status resolves has one place to
 * happen. It resolves nothing here: no brand read, no palette logic, no
 * per-tenant decision. The colours are the fixed set.
 */
export function useStatusStyle(): (status: LiveOrderStatus) => StatusStyle {
  return (status: LiveOrderStatus) => STATUS_STYLE[status] ?? STATUS_STYLE.unknown
}
