import { useStatusStyle } from '../useStatusStyle'
import type { LiveOrderStatus } from '../types'

// The one status badge in the app. Its colours come from the shared status style,
// the same one the board and the history table read, so a status cannot be red in
// one table and green in another.
type Props = {
  status: LiveOrderStatus
  label: string
  size?: 'sm' | 'xs'
}

export function StatusBadge({ status, label, size = 'sm' }: Props) {
  const styleFor = useStatusStyle()
  const style = styleFor(status)
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-semibold ${style.badge} ${
        size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}
