import { useEffect, useId, useRef, useState } from 'react'
import type { AdminOrderDetails } from '../api'
import { safeHttpsUrl } from '../api/loyalty'
import type { Lang, T } from '../i18n'
import {
  BanknoteIcon,
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  CreditCardIcon,
  ReceiptIcon,
  SpinnerIcon,
  WalletIcon,
} from '../icons'
import { formatOrderAge, formatOrderTotal } from '../orders'
import { countNoun } from '../plural'
import type { LiveOrder } from '../types'

type Props = {
  open: boolean
  order: LiveOrder | null
  detail: AdminOrderDetails | null
  loadingDetail: boolean
  t: T
  lang: Lang
  isPending: boolean
  error: string | null
  canConfirmReceipt: boolean
  canAcceptOrder?: boolean
  canAdvanceOrder?: boolean
  advanceLabel?: string | null
  canViewReceipt?: boolean
  canRejectProof: boolean
  canMarkRefunded?: boolean
  canRejectOrder: boolean
  onClose: () => void
  onRefresh?: () => void
  onConfirmReceipt: () => void
  onAcceptOrder?: () => void
  onAdvanceOrder?: () => void
  onReceipt?: () => void
  onRejectProof: () => void
  onMarkRefunded?: () => void
  onRejectOrder: () => void
}

function paymentStatusBadge(
  paymentConfirmed: boolean | undefined,
  paymentStatus: number | undefined,
  t: T,
): { label: string; className: string } {
  if (paymentConfirmed || paymentStatus === 3) {
    return {
      label: t.liveOrders.paymentConfirmed,
      className: 'bg-mint-100 text-[#176B4B]',
    }
  }
  if (paymentStatus === 5) {
    return { label: t.liveOrders.paymentRefundRequired, className: 'bg-gold-50 text-gold-800' }
  }
  if (paymentStatus === 6) {
    return { label: t.liveOrders.paymentRefunded, className: 'bg-mint-100 text-[#176B4B]' }
  }
  if (paymentStatus === 7) {
    return { label: t.liveOrders.paymentVoided, className: 'bg-cream-100 text-ink-500' }
  }
  if (paymentStatus === 4) {
    return {
      label: t.liveOrders.paymentProofRejected,
      className: 'bg-error-50 text-error-700',
    }
  }
  if (paymentStatus === 2) {
    return {
      label: t.liveOrders.proofSubmitted,
      className: 'bg-gold-50 text-gold-800',
    }
  }
  return {
    label: t.liveOrders.paymentAwaitingProof,
    className: 'bg-cream-100 text-ink-500',
  }
}

export function PaymentReviewDrawer({
  open,
  order,
  detail,
  loadingDetail,
  t,
  lang,
  isPending,
  error,
  canConfirmReceipt,
  canAcceptOrder = false,
  canAdvanceOrder = false,
  advanceLabel = null,
  canViewReceipt = false,
  canMarkRefunded = false,
  canRejectProof,
  canRejectOrder,
  onClose,
  onRefresh,
  onConfirmReceipt,
  onAcceptOrder,
  onAdvanceOrder,
  onReceipt,
  onMarkRefunded,
  onRejectProof,
  onRejectOrder,
}: Props) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [failedProofUrl, setFailedProofUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, isPending, onClose])

  if (!open || !order) return null

  const isCash = order.payment === 'cash'
  const paymentStatus = detail?.payment?.paymentStatus ?? order.paymentStatus
  const paymentConfirmed = Boolean(order.paymentConfirmed || paymentStatus === 3)
  const isNewDigitalUnconfirmed = order.status === 'new' && !isCash && !paymentConfirmed
  const statusBadge = paymentStatusBadge(paymentConfirmed, paymentStatus ?? undefined, t)
  const orderStageLabel =
    order.status === 'outForDelivery'
      ? t.liveOrders.outForDelivery
      : order.status === 'deliveredToCustomer'
        ? t.liveOrders.receivedDone
        : t.liveOrders.columns[order.status]
  const safeProofUrl = safeHttpsUrl(detail?.payment?.proofUrl ?? null)
  const imgFailed = safeProofUrl !== null && failedProofUrl === safeProofUrl
  const accountIdentifier = detail?.payment?.accountIdentifier?.trim() || null
  const branchName = lang === 'ar' ? detail?.branchNameAr : detail?.branchNameEn
  const phone = detail?.contactPhone ?? order.phone
  const address = detail?.address?.trim() || null
  const notes = detail?.customerNotes?.trim() || null
  const total = detail?.total ?? order.total
  const discount =
    (detail?.productDiscountAmount ?? 0) + (detail?.deliveryDiscountAmount ?? 0)
  const deliveryFee = detail?.deliveryFee ?? 0
  const vatAmount = detail?.vatAmount ?? 0
  const showConfirmReceipt = isNewDigitalUnconfirmed && canConfirmReceipt
  const showAcceptOrder = order.status === 'new' && !isNewDigitalUnconfirmed && canAcceptOrder && Boolean(onAcceptOrder)
  const showAdvance = (order.status === 'preparing' || order.status === 'ready') && canAdvanceOrder && Boolean(advanceLabel) && Boolean(onAdvanceOrder)
  const showReceiptBtn = !isCash && paymentConfirmed && canViewReceipt && Boolean(onReceipt)
  const showMarkRefunded = paymentStatus === 5 && canMarkRefunded && Boolean(onMarkRefunded)
  const showRejectProof = isNewDigitalUnconfirmed && canRejectProof && paymentStatus === 2
  const showRejectOrder = order.status === 'new' && canRejectOrder
  const hasFooter = showConfirmReceipt || showAcceptOrder || showAdvance || showReceiptBtn || showMarkRefunded || showRejectProof || showRejectOrder

  return (
    <div
      dir={t.dir}
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label={t.actions.close}
        onClick={() => {
          if (!isPending) onClose()
        }}
        className="animate-fade-in absolute inset-0 bg-ink-900/50 backdrop-blur-[2px]"
      />

      <aside className="animate-drawer-end-in relative z-10 flex h-full w-full max-w-[480px] flex-col border-s border-line bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-line bg-cream-50/70 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="text-base font-extrabold text-ink-900">
                {isNewDigitalUnconfirmed ? t.liveOrders.reviewPaymentTitle : t.liveOrders.orderDetails}
              </h2>
              <bdi className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-brand-700 ring-1 ring-line">
                {order.id}
              </bdi>
              <span className="rounded-lg bg-cream-100 px-2 py-0.5 text-[11px] font-bold text-ink-700">
                {orderStageLabel}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
              <span className="font-semibold text-ink-700">{order.customer}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <ClockIcon className="h-3.5 w-3.5" />
                {t.liveOrders.since} {formatOrderAge(order.minutes, lang)}
              </span>
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => {
              if (!isPending) onClose()
            }}
            aria-label={t.actions.close}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink-500 transition-colors hover:bg-cream-50 hover:text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-xs font-semibold text-brand-700"
            >
              {error}
            </div>
          )}

          {/* Payment & Uploaded Proof Image */}
          <section className="rounded-2xl border border-line bg-cream-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-ink-900">
                {isCash ? (
                  <BanknoteIcon className="h-4 w-4 text-brand-600" />
                ) : order.payment === 'instapay' ? (
                  <CreditCardIcon className="h-4 w-4 text-brand-600" />
                ) : (
                  <WalletIcon className="h-4 w-4 text-brand-600" />
                )}
                {t.liveOrders[order.payment]}
              </span>
              {!isCash && (
                <span className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${statusBadge.className}`}>
                  {statusBadge.label}
                </span>
              )}
            </div>

            {!isCash && accountIdentifier && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-line">
                <span className="font-semibold text-ink-500">{t.liveOrders.accountIdentifier}</span>
                <bdi dir="ltr" className="font-bold text-ink-900">
                  {accountIdentifier}
                </bdi>
              </div>
            )}

            {!isCash && (
              <div className="mt-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-ink-700">{t.liveOrders.proofImage}</h3>
                  <div className="flex items-center gap-3">
                    {onRefresh && (
                      <button
                        type="button"
                        onClick={onRefresh}
                        disabled={loadingDetail || isPending}
                        className="text-[11px] font-bold text-ink-500 underline decoration-line underline-offset-2 hover:text-brand-700 disabled:opacity-50"
                      >
                        {t.liveOrders.refreshProof}
                      </button>
                    )}
                    {safeProofUrl && (
                      <a
                        href={safeProofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-brand-600 underline decoration-brand-300 underline-offset-2 hover:text-brand-700"
                      >
                        {t.liveOrders.openProofImage}
                      </a>
                    )}
                  </div>
                </div>

                {loadingDetail && !safeProofUrl ? (
                  <div className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-white p-6 text-center text-xs font-semibold text-ink-500">
                    <SpinnerIcon className="h-5 w-5 animate-spin text-brand-600" />
                    <span>{t.liveOrders.loadingDetails}</span>
                  </div>
                ) : safeProofUrl && !imgFailed ? (
                  <a
                    href={safeProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-xl border border-line bg-white p-2 transition-shadow hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                  >
                    <img
                      src={safeProofUrl}
                      alt={t.liveOrders.proofImage}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedProofUrl(safeProofUrl)}
                      className="max-h-72 w-full rounded-lg bg-cream-50 object-contain"
                    />
                  </a>
                ) : imgFailed ? (
                  <div className="rounded-xl border border-dashed border-brand-200 bg-brand-50/60 p-4 text-center text-xs font-semibold text-brand-700">
                    <p>{t.liveOrders.proofLoadError}</p>
                    {safeProofUrl && (
                      <a
                        href={safeProofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-block underline"
                      >
                        {t.liveOrders.openProofImage}
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-line bg-white p-5 text-center text-xs font-semibold text-ink-500">
                    {t.liveOrders.noProofImage}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Customer & Fulfilment Details */}
          <section className="rounded-2xl border border-line bg-white p-4">
            <h3 className="text-xs font-bold text-ink-500">{t.liveOrders.orderDetails}</h3>
            <dl className="mt-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-500">{t.orders.cols.customer}</dt>
                <dd className="font-bold text-ink-900">{order.customer}</dd>
              </div>
              {phone && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-500">{t.settings.phone}</dt>
                  <dd>
                    <bdi dir="ltr" className="font-bold tabular-nums text-ink-900">
                      {phone}
                    </bdi>
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-500">{t.orders.cols.status}</dt>
                <dd className="font-semibold text-ink-900">{t.liveOrders[order.fulfilment]}</dd>
              </div>
              {branchName && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-500">{t.liveOrders.branch}</dt>
                  <dd className="font-semibold text-ink-900">{branchName}</dd>
                </div>
              )}
              {address && (
                <div className="flex items-start justify-between gap-4 border-t border-line/60 pt-2">
                  <dt className="shrink-0 text-ink-500">{t.liveOrders.address}</dt>
                  <dd className="text-end font-semibold text-ink-900">{address}</dd>
                </div>
              )}
              {notes && (
                <div className="rounded-xl bg-gold-50/80 px-3 py-2 text-ink-900">
                  <p className="text-[11px] font-bold text-gold-800">{t.liveOrders.notes}</p>
                  <p className="mt-0.5 text-xs">{notes}</p>
                </div>
              )}
            </dl>
          </section>

          {/* Items & Pricing Summary */}
          <section className="rounded-2xl border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-ink-500">{t.orders.cols.items}</h3>
              <span className="text-xs font-bold tabular-nums text-ink-500">
                {countNoun(lang, 'items', order.itemCount)}
              </span>
            </div>

            <ul className="mt-2.5 divide-y divide-line/60">
              {detail?.items.length
                ? detail.items.map((item) => (
                    <li
                      key={item.orderItemId}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-ink-900">
                          {item.sizeName ? `${item.itemName ?? ''} (${item.sizeName})` : item.itemName}
                        </p>
                        <p className="text-[11px] tabular-nums text-ink-500">
                          ×{item.quantity} · {formatOrderTotal(item.unitPrice, lang)}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-ink-900">
                        {formatOrderTotal(item.lineTotal, lang)}
                      </span>
                    </li>
                  ))
                : order.lines.map((line, index) => (
                    <li
                      key={`${order.id}-drawer-${index}`}
                      className="flex items-center justify-between gap-3 py-2 text-xs"
                    >
                      <span className="font-bold text-ink-900">{line.name}</span>
                      {line.extras && (
                        <span className="shrink-0 font-semibold tabular-nums text-ink-500">
                          {line.extras}
                        </span>
                      )}
                    </li>
                  ))}
            </ul>

            <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
              {detail && (
                <div className="flex items-center justify-between text-ink-500">
                  <dt>{t.liveOrders.subtotal}</dt>
                  <dd className="tabular-nums">{formatOrderTotal(detail.subTotal, lang)}</dd>
                </div>
              )}
              {deliveryFee > 0 && (
                <div className="flex items-center justify-between text-ink-500">
                  <dt>{t.liveOrders.deliveryFee}</dt>
                  <dd className="tabular-nums">{formatOrderTotal(deliveryFee, lang)}</dd>
                </div>
              )}
              {discount > 0 && (
                <div className="flex items-center justify-between text-mint-600">
                  <dt>{t.liveOrders.discount}</dt>
                  <dd className="tabular-nums">-{formatOrderTotal(discount, lang)}</dd>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex items-center justify-between text-ink-500">
                  <dt>{t.liveOrders.vat}</dt>
                  <dd className="tabular-nums">{formatOrderTotal(vatAmount, lang)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-line/70 pt-2 text-sm font-extrabold text-ink-900">
                <dt>{t.liveOrders.total}</dt>
                <dd className="tabular-nums text-brand-600">{formatOrderTotal(total, lang)}</dd>
              </div>
            </dl>
          </section>
        </div>

        {hasFooter && (
          <footer className="border-t border-line bg-cream-50/70 px-5 py-4">
            <div className="flex flex-col gap-2.5">
              {showConfirmReceipt && (
                <button
                  type="button"
                  onClick={onConfirmReceipt}
                  disabled={isPending}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-mint-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#178257] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-100"
                >
                  {isPending ? (
                    <SpinnerIcon className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircleIcon className="h-4 w-4" />
                  )}
                  {t.liveOrders.confirmReceipt}
                </button>
              )}

              {showAcceptOrder && (
                <button
                  type="button"
                  onClick={onAcceptOrder}
                  disabled={isPending}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
                  {t.liveOrders.accept}
                </button>
              )}

              {showAdvance && (
                <button
                  type="button"
                  onClick={onAdvanceOrder}
                  disabled={isPending}
                  className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none ${
                    order.status === 'ready'
                      ? 'bg-mint-600 text-white hover:bg-[#178257] focus-visible:ring-2 focus-visible:ring-mint-100'
                      : 'bg-gold-400 text-on-gold hover:bg-gold-500 focus-visible:ring-2 focus-visible:ring-gold-200'
                  }`}
                >
                  {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
                  {advanceLabel}
                </button>
              )}

              {showMarkRefunded && (
                <button
                  type="button"
                  onClick={onMarkRefunded}
                  disabled={isPending}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
                  {t.liveOrders.markRefunded}
                </button>
              )}

              {showReceiptBtn && (
                <button
                  type="button"
                  onClick={onReceipt}
                  disabled={isPending}
                  className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 text-xs font-bold text-ink-700 transition-colors hover:border-brand-300 hover:bg-cream-50 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  <ReceiptIcon className="h-4 w-4 text-brand-600" />
                  {t.liveOrders.viewReceipt}
                </button>
              )}

              {(showRejectProof || showRejectOrder) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {showRejectProof && (
                    <button
                      type="button"
                      onClick={onRejectProof}
                      disabled={isPending}
                      className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 text-xs font-bold text-error-700 transition-colors hover:border-error-300 hover:bg-error-100 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-error-200"
                    >
                      {t.liveOrders.rejectProof}
                    </button>
                  )}
                  {showRejectOrder && (
                    <button
                      type="button"
                      onClick={onRejectOrder}
                      disabled={isPending}
                      className={`inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 text-xs font-bold text-error-700 transition-colors hover:border-error-300 hover:bg-error-100 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-error-200 ${
                        !showRejectProof ? 'sm:col-span-2' : ''
                      }`}
                    >
                      {t.liveOrders.reject}
                    </button>
                  )}
                </div>
              )}
            </div>
          </footer>
        )}
      </aside>
    </div>
  )
}
