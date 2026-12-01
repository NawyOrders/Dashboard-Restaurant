import type { Lang } from '../i18n'
import type { DailyDiscountType, DailyOfferStatus } from '../api/dailyOffers'

export type DailyOffersCopy = {
  title: string
  subtitle: string
  add: string
  empty: string
  sessionNote: string
  window: (from: string, to: string) => string
  overnight: string
  titleAr: string
  titleEn: string
  descriptionAr: string
  descriptionEn: string
  dailyStart: string
  dailyEnd: string
  starts: string
  ends: string
  discountType: string
  discountTypes: Record<DailyDiscountType, string>
  discountValue: string
  percentHint: string
  items: string
  addItem: string
  removeItem: string
  overridePrice: string
  enabled: string
  notifyCustomers: string
  editItems: string
  saveItems: string
  created: string
  itemsSaved: string
  toggled: string
  invalid: string
  statuses: Record<DailyOfferStatus, string>
}

export const dailyOffersCopy: Record<Lang, DailyOffersCopy> = {
  ar: {
    title: 'عروض الهابي آور اليومية',
    subtitle: 'عروض بتتكرر كل يوم في نفس الوقت',
    add: 'عرض يومي جديد',
    empty: 'لسه مفيش عروض يومية اتعملت في الجلسة دي.',
    sessionNote: 'السيرفر مفيهوش قايمة لعروض الهابي آور، فالعروض اللي بتعملها بتظهر هنا لحد ما تعمل ريفريش.',
    window: (from, to) => `كل يوم من ${from} إلى ${to}`,
    overnight: 'بتعدي منتصف الليل',
    titleAr: 'العنوان بالعربي',
    titleEn: 'العنوان بالإنجليزي',
    descriptionAr: 'الوصف بالعربي',
    descriptionEn: 'الوصف بالإنجليزي',
    dailyStart: 'بداية الوقت اليومي',
    dailyEnd: 'نهاية الوقت اليومي',
    starts: 'بداية الحملة',
    ends: 'نهاية الحملة',
    discountType: 'نوع الخصم',
    discountTypes: { Percentage: 'نسبة مئوية', FixedOverridePrice: 'سعر ثابت لكل صنف' },
    discountValue: 'نسبة الخصم %',
    percentHint: 'رقم أكبر من 0 وأقل من 100',
    items: 'الأصناف',
    addItem: 'إضافة صنف',
    removeItem: 'حذف',
    overridePrice: 'السعر في العرض',
    enabled: 'مفعّل',
    notifyCustomers: 'ابعت إشعار للعملاء',
    editItems: 'تعديل الأصناف',
    saveItems: 'حفظ الأصناف',
    created: 'العرض اليومي اتعمل',
    itemsSaved: 'الأصناف اتحدثت',
    toggled: 'حالة العرض اتغيرت',
    invalid: 'راجع البيانات: العناوين والأوقات والأصناف والخصم.',
    statuses: { Disabled: 'موقوف', Scheduled: 'مجدول', ActiveNow: 'شغال دلوقتي', OutsideDailyWindow: 'برة وقت العرض', Expired: 'منتهي' },
  },
  en: {
    title: 'Daily happy hour offers',
    subtitle: 'Offers that repeat every day in the same time window',
    add: 'New daily offer',
    empty: 'No daily offers created in this session yet.',
    sessionNote: 'The backend has no list of daily offers, so offers you create show here until you reload.',
    window: (from, to) => `Every day ${from} to ${to}`,
    overnight: 'Runs past midnight',
    titleAr: 'Title (Arabic)',
    titleEn: 'Title (English)',
    descriptionAr: 'Description (Arabic)',
    descriptionEn: 'Description (English)',
    dailyStart: 'Daily start time',
    dailyEnd: 'Daily end time',
    starts: 'Campaign starts',
    ends: 'Campaign ends',
    discountType: 'Discount type',
    discountTypes: { Percentage: 'Percentage', FixedOverridePrice: 'Fixed price per item' },
    discountValue: 'Discount %',
    percentHint: 'A number above 0 and below 100',
    items: 'Items',
    addItem: 'Add item',
    removeItem: 'Remove',
    overridePrice: 'Offer price',
    enabled: 'Enabled',
    notifyCustomers: 'Notify customers',
    editItems: 'Edit items',
    saveItems: 'Save items',
    created: 'Daily offer created',
    itemsSaved: 'Items updated',
    toggled: 'Offer status changed',
    invalid: 'Check the titles, times, items and discount.',
    statuses: { Disabled: 'Paused', Scheduled: 'Scheduled', ActiveNow: 'Live now', OutsideDailyWindow: 'Outside daily window', Expired: 'Expired' },
  },
}
