import { useEffect, useState, type FormEvent } from 'react'
import { getApiErrorMessage } from '../errorMessages'
import type { Lang } from '../i18n'
import { SpinnerIcon, UtensilsIcon } from '../icons'
import { PasswordInput } from './PasswordInput'
import { FIELD_MESSAGE, firstError, isFieldInvalid, liveError, requiredError, type Rule } from '../validation'
import {
  acceptInvitation,
  InvitationError,
  verifyInvitation,
  type InvitationErrorCode,
  type VerifiedInvitation,
} from '../invitation'
import { isStrongPassword } from '../setPassword'

export const INVITATION_PATH = '/invitation'
export const ACCEPT_INVITATION_PATH = '/accept-invitation'
export const INVITATION_PATHS: readonly string[] = [INVITATION_PATH, ACCEPT_INVITATION_PATH]

const copy = {
  ar: {
    dir: 'rtl' as const,
    toggle: 'English',
    brand: 'نوي أوردرز',
    verifying: 'جارٍ التحقق من رابط الدعوة…',
    title: 'قبول دعوة الفريق',
    subtitle: 'اختر كلمة مرور لتفعيل حسابك وبدء العمل',
    invitedAs: 'الدور الوظيفي',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور الجديدة',
    confirm: 'تأكيد كلمة المرور',
    show: 'إظهار',
    hide: 'إخفاء',
    rule: '٨ أحرف على الأقل، مع حرف كبير وحرف صغير ورقم ورمز خاص.',
    mismatch: 'كلمتا المرور غير متطابقتين.',
    fieldErrors: {
      passwordRequired: 'اختر كلمة مرور.',
      passwordWeak: 'كلمة المرور غير قوية بما يكفي.',
      confirmRequired: 'أعد كتابة كلمة المرور.',
      confirmMismatch: 'كلمتا المرور غير متطابقتين.',
    },
    submit: 'تفعيل الحساب',
    submitting: 'جارٍ التفعيل…',
    doneTitle: 'تم تفعيل حسابك',
    doneText: 'يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    login: 'الذهاب لتسجيل الدخول',
    errors: {
      validation: 'تأكد من كلمة المرور القوية وتطابق التأكيد وصلاحية رابط الدعوة.',
      conflict: 'هذه الدعوة مقبولة بالفعل أو تم إلغاؤها.',
      rateLimited: 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.',
      notFound: 'لم يتم العثور على الدعوة. اطلب من المالك إعادة إرسالها.',
      network: 'تعذّر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.',
      timeout: 'انتهت مهلة الطلب. حاول مرة أخرى.',
      service: 'حدثت مشكلة في الخدمة. حاول مرة أخرى بعد قليل.',
      invalidResponse: 'ردّ غير متوقع من الخادم. حاول مرة أخرى.',
      configuration: 'هذه النسخة غير موصولة بخادم المطعم.',
    } satisfies Record<InvitationErrorCode, string>,
  },
  en: {
    dir: 'ltr' as const,
    toggle: 'العربية',
    brand: 'Nawy Orders',
    verifying: 'Verifying invitation link…',
    title: 'Accept team invitation',
    subtitle: 'Choose a password to activate your account and get started',
    invitedAs: 'Role',
    email: 'Email',
    password: 'New password',
    confirm: 'Confirm password',
    show: 'Show',
    hide: 'Hide',
    rule: 'At least 8 characters with an uppercase letter, a lowercase letter, a digit and a special character.',
    mismatch: 'Passwords do not match.',
    fieldErrors: {
      passwordRequired: 'Choose a password.',
      passwordWeak: 'That password is not strong enough.',
      confirmRequired: 'Repeat the password.',
      confirmMismatch: 'The passwords do not match.',
    },
    submit: 'Activate account',
    submitting: 'Activating…',
    doneTitle: 'Your account is active',
    doneText: 'You can now sign in with your new password.',
    login: 'Go to sign in',
    errors: {
      validation: 'Check that the invitation link is valid and that both passwords match and meet complexity rules.',
      conflict: 'This invitation has already been accepted or cancelled.',
      rateLimited: 'Too many attempts. Wait a moment and try again.',
      notFound: 'Invitation was not found. Ask the owner to resend it.',
      network: 'Could not reach the server. Check your connection and try again.',
      timeout: 'The request timed out. Try again.',
      service: 'The service had a problem. Try again shortly.',
      invalidResponse: 'The server sent an unexpected reply. Try again.',
      configuration: 'This build is not connected to a restaurant server.',
    } satisfies Record<InvitationErrorCode, string>,
  },
}

type Props = {
  lang: Lang
  onToggleLang: () => void
  onDone: () => void
}

const INPUT =
  'block min-h-14 w-full min-w-0 rounded-xl border border-line-strong bg-white px-4 py-3 text-left text-base text-ink-900 outline-none hover:border-ink-500/60 focus-visible:border-brand-600 focus-visible:ring-2 focus-visible:ring-brand-600/25 disabled:bg-cream-100 aria-[invalid=true]:border-[color:var(--c-error-600,#DC2626)] aria-[invalid=true]:bg-[color:var(--c-error-50,#FEF2F2)] aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-[color:var(--c-error-200,#FECACA)]'

export function AcceptInvitation({ lang, onToggleLang, onDone }: Props) {
  const t = copy[lang]
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  const token = (params.get('token') ?? '').trim()

  const [verifying, setVerifying] = useState(true)
  const [invitation, setInvitation] = useState<VerifiedInvitation | null>(null)
  const [verifyError, setVerifyError] = useState<{ code: InvitationErrorCode; serverCode: string | null } | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitError, setSubmitError] = useState<{ code: InvitationErrorCode; serverCode: string | null } | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!token) {
      setVerifying(false)
      setVerifyError({ code: 'validation', serverCode: 'StaffInvitation.InvalidToken' })
      return
    }
    const controller = new AbortController()
    setVerifying(true)
    setVerifyError(null)
    verifyInvitation(token, controller.signal)
      .then((details) => {
        if (controller.signal.aborted) return
        setInvitation(details)
        setVerifying(false)
      })
      .catch((caught) => {
        if (controller.signal.aborted) return
        if (caught instanceof InvitationError) {
          setVerifyError({ code: caught.code, serverCode: caught.serverCode })
        } else {
          setVerifyError({ code: 'service', serverCode: null })
        }
        setVerifying(false)
      })
    return () => controller.abort()
  }, [token])


  const resolveErrorText = (err: { code: InvitationErrorCode; serverCode: string | null }): string =>
    getApiErrorMessage(err.serverCode, lang) ?? t.errors[err.code]

  type Key = 'passwordRequired' | 'passwordWeak' | 'confirmRequired' | 'confirmMismatch'
  const passwordRules: Rule<Key>[] = [
    requiredError('passwordRequired'),
    (value) => (value && !isStrongPassword(value) ? 'passwordWeak' : null),
  ]
  const confirmRules: Rule<Key>[] = [
    requiredError('confirmRequired'),
    (value) => (value && value !== password ? 'confirmMismatch' : null),
  ]
  const fieldMessage = (key: Key) => t.fieldErrors[key]
  const liveMessage = (value: string, rules: Rule<Key>[]): string | null => {
    const key = liveError(value, rules, submitted)
    return key ? fieldMessage(key) : null
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending || !invitation) return
    setSubmitted(true)
    if (firstError(password, passwordRules) || firstError(confirm, confirmRules)) return
    setSubmitError(null)
    setPending(true)
    try {
      await acceptInvitation({ token, newPassword: password, confirmPassword: confirm })
      setDone(true)
    } catch (caught) {
      if (caught instanceof InvitationError) {
        setSubmitError({ code: caught.code, serverCode: caught.serverCode })
      } else {
        setSubmitError({ code: 'service', serverCode: null })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <main dir={t.dir} lang={lang} className="flex min-h-screen min-h-[100svh] flex-col bg-cream-50 px-5 text-ink-900 sm:px-10" aria-labelledby="invite-heading">
      <header className="flex items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2.5 text-brand-600">
          <UtensilsIcon className="h-6 w-6" />
          <p className="text-base font-extrabold"><bdi>{t.brand}</bdi></p>
        </div>
        <button type="button" onClick={onToggleLang} className="min-h-11 rounded-lg border border-line-strong px-3 text-sm font-bold hover:border-brand-600 hover:text-brand-600">
          {t.toggle}
        </button>
      </header>
      <div className="flex flex-1 items-center justify-center py-8">
        <div className="w-full max-w-[26rem]">
          {verifying ? (
            <div role="status" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-6 shadow-card text-sm font-semibold text-ink-700">
              <SpinnerIcon className="h-5 w-5 text-brand-600" />
              <span>{t.verifying}</span>
            </div>
          ) : done ? (
            <div role="status" className="rounded-2xl border border-line bg-white p-6 shadow-card">
              <h1 id="invite-heading" className="text-2xl font-extrabold">{t.doneTitle}</h1>
              <p className="mt-2 text-sm text-ink-500">{t.doneText}</p>
              <button type="button" onClick={onDone} className="mt-5 min-h-12 w-full rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700">
                {t.login}
              </button>
            </div>
          ) : verifyError || !invitation ? (
            <div role="alert" className="rounded-2xl border border-error-200 bg-white p-6 shadow-card">
              <h1 id="invite-heading" className="text-xl font-extrabold text-ink-900">{t.title}</h1>
              <p className="mt-3 rounded-xl bg-brand-600/5 px-4 py-3 text-sm font-medium text-brand-600">
                {verifyError ? resolveErrorText(verifyError) : t.errors.validation}
              </p>
              <button type="button" onClick={onDone} className="mt-5 min-h-11 w-full rounded-xl border border-line-strong px-4 text-sm font-bold text-ink-700 hover:border-brand-600 hover:text-brand-600">
                {t.login}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6 shadow-card">
              <div>
                <h1 id="invite-heading" className="text-2xl font-extrabold">{t.title}</h1>
                <p className="mt-1 text-sm text-ink-500">{t.subtitle}</p>
              </div>
              <div className="rounded-xl border border-line bg-cream-50/70 px-4 py-3 text-sm">
                <p className="font-bold text-ink-900">{invitation.fullName}</p>
                <p className="mt-0.5 text-xs text-ink-500" dir="ltr">{invitation.email}</p>
                <p className="mt-1 text-xs font-semibold text-brand-700">{t.invitedAs}: {invitation.roleName}</p>
              </div>
              {submitError && (
                <p role="alert" className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-medium text-error-700">
                  {resolveErrorText(submitError)}
                </p>
              )}
              <div>
                <label htmlFor="invite-password" className="mb-1.5 block text-sm font-bold">{t.password}</label>
                <PasswordInput
                  id="invite-password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  disabled={pending}
                  ariaInvalid={isFieldInvalid(password, passwordRules, submitted)}
                  dir={t.dir}
                  showLabel={t.show}
                  hideLabel={t.hide}
                  className={INPUT}
                  buttonClassName="h-11 w-11"
                />
                {liveMessage(password, passwordRules) ? (
                  <span role="alert" className={FIELD_MESSAGE}>{liveMessage(password, passwordRules)}</span>
                ) : (
                  <span className="mt-1 block text-xs text-ink-500">{t.rule}</span>
                )}
              </div>
              <div>
                <label htmlFor="invite-confirm-password" className="mb-1.5 block text-sm font-bold">{t.confirm}</label>
                <PasswordInput
                  id="invite-confirm-password"
                  value={confirm}
                  onChange={setConfirm}
                  autoComplete="new-password"
                  disabled={pending}
                  ariaInvalid={isFieldInvalid(confirm, confirmRules, submitted)}
                  dir={t.dir}
                  showLabel={t.show}
                  hideLabel={t.hide}
                  className={INPUT}
                  buttonClassName="h-11 w-11"
                />
                {liveMessage(confirm, confirmRules) && (
                  <span role="alert" className={FIELD_MESSAGE}>{liveMessage(confirm, confirmRules)}</span>
                )}
              </div>
              <button type="submit" disabled={pending} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60">
                {pending && <SpinnerIcon className="h-4 w-4" />}
                {pending ? t.submitting : t.submit}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
