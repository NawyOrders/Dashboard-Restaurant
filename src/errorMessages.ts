import type { Lang } from './i18n'

// Human-readable EN & AR messages keyed by backend error codes (Staff Management & Auth guide section 4).
// Raw server error strings are never surfaced directly; only allow-listed codes map to static copy.
export const API_ERROR_MESSAGES: Record<string, { en: string; ar: string }> = {
  'StaffInvitation.NotFound': {
    en: 'Invitation was not found.',
    ar: 'لم يتم العثور على الدعوة.',
  },
  'StaffInvitation.EmailConflict': {
    en: 'Unable to send an invitation to this email address.',
    ar: 'لا يمكن إرسال دعوة إلى هذا البريد الإلكتروني.',
  },
  'StaffInvitation.InvalidToken': {
    en: 'This invitation link is invalid.',
    ar: 'رابط الدعوة غير صالح.',
  },
  'StaffInvitation.TokenExpired': {
    en: 'This invitation link has expired. Ask the owner to resend it.',
    ar: 'انتهت صلاحية رابط الدعوة. اطلب من المالك إعادة الإرسال.',
  },
  'StaffInvitation.TokenCancelled': {
    en: 'This invitation has been cancelled.',
    ar: 'تم إلغاء هذه الدعوة.',
  },
  'StaffInvitation.TokenAlreadyUsed': {
    en: 'This invitation has already been accepted.',
    ar: 'تم قبول هذه الدعوة بالفعل.',
  },
  'StaffInvitation.AlreadyAccepted': {
    en: 'An accepted invitation cannot be resent or cancelled.',
    ar: 'لا يمكن إعادة إرسال أو إلغاء دعوة مقبولة بالفعل.',
  },
  'StaffInvitation.AlreadyCancelled': {
    en: 'This invitation has already been cancelled.',
    ar: 'تم إلغاء هذه الدعوة بالفعل.',
  },
  'StaffInvitation.ResendCooldown': {
    en: 'Please wait 60 seconds before resending this invitation.',
    ar: 'يرجى الانتظار 60 ثانية قبل إعادة إرسال الدعوة.',
  },
  'StaffUser.NotFound': {
    en: 'Staff member was not found.',
    ar: 'لم يتم العثور على الموظف.',
  },
  'StaffUser.BranchNotFound': {
    en: 'One or more selected branches were not found.',
    ar: 'لم يتم العثور على فرع أو أكثر من الفروع المحددة.',
  },
  'StaffUser.CannotAssignOwnerRole': {
    en: 'The Owner role cannot be assigned to staff members.',
    ar: 'لا يمكن تعيين دور المالك للموظفين.',
  },
  'StaffUser.CannotModifyOwner': {
    en: 'The restaurant owner account cannot be modified.',
    ar: 'لا يمكن تعديل حساب مالك المطعم.',
  },
  'StaffUser.CannotDeactivateOwner': {
    en: 'The restaurant owner account cannot be deactivated.',
    ar: 'لا يمكن تعطيل حساب مالك المطعم.',
  },
  'StaffUser.CannotDeactivateSelf': {
    en: 'You cannot deactivate your own account.',
    ar: 'لا يمكنك تعطيل حسابك الشخصي.',
  },
  'StaffUser.CannotDeleteOwner': {
    en: 'The restaurant owner account cannot be deleted.',
    ar: 'لا يمكن حذف حساب مالك المطعم.',
  },
  'StaffUser.CannotDeleteSelf': {
    en: 'You cannot delete your own account.',
    ar: 'لا يمكنك حذف حسابك الشخصي.',
  },
  'StaffUser.AlreadyDeactivated': {
    en: 'This staff account is already deactivated.',
    ar: 'هذا الحساب معطل بالفعل.',
  },
  'StaffUser.AlreadyActive': {
    en: 'This staff account is already active.',
    ar: 'هذا الحساب مفعل بالفعل.',
  },
  'StaffUser.Inactive': {
    en: 'This account is deactivated.',
    ar: 'هذا الحساب معطل.',
  },
  'StaffUser.OwnerBranchesNotApplicable': {
    en: 'The owner has access to all branches and does not need branch assignments.',
    ar: 'يمتلك المالك صلاحية على جميع الفروع ولا يحتاج لتعيين فروع.',
  },
  'Role.NotFound': {
    en: 'Selected role was not found.',
    ar: 'الدور المحدد غير موجود.',
  },
  'Auth.InvalidCredentials': {
    en: 'Invalid email or password.',
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  },
  'Auth.InactiveAccount': {
    en: 'Your account has been deactivated. Contact your manager.',
    ar: 'تم تعطيل حسابك. تواصل مع المدير.',
  },
  'Auth.LockedOut': {
    en: 'Your account is temporarily locked. Please try again later.',
    ar: 'تم قفل حسابك مؤقتاً. حاول مرة أخرى لاحقاً.',
  },
  'Auth.InvalidCurrentPassword': {
    en: 'Your current password is incorrect.',
    ar: 'كلمة المرور الحالية غير صحيحة.',
  },
  'Auth.InvalidPasswordChangeToken': {
    en: 'Confirmation expired. Please try changing your password again.',
    ar: 'انتهت صلاحية تأكيد التغيير. يرجى المحاولة مرة أخرى.',
  },
  'Password.Complexity': {
    en: 'Password does not meet security requirements (8+ chars, upper, lower, number, symbol).',
    ar: 'كلمة المرور لا تستوفي شروط الأمان (8 أحرف على الأقل، حرف كبير وصغير، رقم، ورمز).',
  },
  'RateLimit.Exceeded': {
    en: 'Too many requests. Please wait a moment and try again.',
    ar: 'عدد طلبات كبير جداً. يرجى الانتظار والمحاولة لاحقاً.',
  },
}

export function extractKnownErrorCode(errors: Record<string, string> | null | undefined): string | null {
  if (!errors) return null
  for (const key of Object.keys(errors)) {
    if (Object.prototype.hasOwnProperty.call(API_ERROR_MESSAGES, key)) return key
  }
  return null
}

export function getApiErrorMessage(code: string | null | undefined, lang: Lang): string | null {
  if (!code) return null
  const entry = API_ERROR_MESSAGES[code]
  return entry ? entry[lang] : null
}

export function extractKnownErrorCodeFromBody(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  const errors = (body as { errors?: unknown }).errors
  if (typeof errors !== 'object' || errors === null || Array.isArray(errors)) return null
  for (const key of Object.keys(errors)) {
    if (Object.prototype.hasOwnProperty.call(API_ERROR_MESSAGES, key)) return key
  }
  return null
}
