import type { Lang } from '../i18n'
import type { LoyaltyIssue, LoyaltyRewardType } from '../api/loyalty'

export type LoyaltyCopy = {
  title: string
  subtitle: string
  ownerOnly: string
  enabled: string
  disabledHint: string
  pointValue: (egp: string) => string
  tabProgram: string
  tabRewards: string
  names: string
  programNameAr: string
  programNameEn: string
  guardrails: string
  currencyValuePerPoint: string
  currencyValueHint: string
  minPointsToRedeem: string
  maxDiscountPercent: string
  maxDiscountHint: string
  allowStacking: string
  inactivityDays: string
  neverExpire: string
  earning: string
  spendRatio: string
  pointsPerBlock: string
  blockAmount: string
  orderCount: string
  pointsPerOrder: string
  nthMilestone: string
  nthBonus: string
  signupBonus: string
  referralBonus: string
  priceRanges: string
  priceRangesEnabled: string
  priceRangeMin: string
  priceRangeMax: string
  priceRangePoints: string
  priceRangesHint: string
  addPriceRange: string
  tiers: string
  tiersEmpty: string
  tiersHint: string
  addTier: string
  tierCode: string
  tierNameAr: string
  tierNameEn: string
  tierMin: string
  tierMultiplier: string
  streaks: string
  streaksEnabled: string
  streakWindow: string
  streakGrace: string
  streaksHint: string
  milestones: string
  addMilestone: string
  milestoneOrders: string
  milestoneBadgeAr: string
  milestoneBadgeEn: string
  milestoneMultiplier: string
  milestoneBonus: string
  milestoneShield: string
  openEnded: string
  remove: string
  save: string
  saved: string
  statusSaved: string
  notConfigured: string
  conflict: string
  simulator: string
  simSubtotal: string
  simDiscount: string
  simOrders: string
  simNet: string
  simPoints: string
  simEgp: (value: string) => string
  simMultiplier: string
  simBreakdown: string
  simSpend: string
  simOrderPoints: string
  simNth: string
  simBracket: string
  simMargin: string
  filterAll: string
  filterActive: string
  filterInactive: string
  rewardDeleted: string
  rewardsFilters: Record<'all' | 'active' | 'inactive', string>
  issues: Record<LoyaltyIssue, string>
  rewardsAdd: string
  rewardsEdit: string
  rewardsEmpty: string
  rewardTypes: Record<LoyaltyRewardType, string>
  rewardType: string
  titleAr: string
  titleEn: string
  descAr: string
  descEn: string
  pointsCost: string
  menuItem: string
  menuItemPick: string
  discountAmount: string
  discountPercent: string
  maxDiscountAmount: string
  minOrder: string
  validityDays: string
  maxPerCustomer: string
  sortOrder: string
  active: string
  image: string
  imageHint: string
  imageBad: string
  imageFailed: string
  keepsImage: string
  points: string
  invalidReward: string
  confirmDelete: string
  rewardToggled: string
  noLimit: string
}

const ar: LoyaltyCopy = {
  title: 'برنامج الولاء',
  subtitle: 'نقاط ومكافآت لعملائك. للمالك فقط.',
  ownerOnly: 'برنامج الولاء متاح لمالك المطعم فقط.',
  enabled: 'تفعيل برنامج الولاء',
  disabledHint: 'البرنامج مقفول. العملاء مش هيشوفوا النقاط ولا المكافآت.',
  pointValue: (egp) => `100 نقطة = ${egp} ج.م`,
  tabProgram: 'قواعد البرنامج',
  tabRewards: 'المكافآت',
  names: 'اسم البرنامج',
  programNameAr: 'الاسم بالعربي',
  programNameEn: 'الاسم بالإنجليزي',
  guardrails: 'ضوابط الاستبدال',
  currencyValuePerPoint: 'قيمة النقطة (ج.م)',
  currencyValueHint: 'مثال: 0.10 يعني كل 100 نقطة بـ 10 جنيه.',
  minPointsToRedeem: 'أقل رصيد للاستبدال (نقطة)',
  maxDiscountPercent: 'أقصى خصم من النقاط (% من الطلب)',
  maxDiscountHint: 'بين 0 و 100.',
  allowStacking: 'السماح بدمج المكافأة مع كوبون خصم',
  inactivityDays: 'انتهاء النقاط بعد عدم نشاط (يوم)',
  neverExpire: 'النقاط ما بتنتهيش',
  earning: 'قواعد كسب النقاط',
  spendRatio: 'نقاط على قيمة الطلب',
  pointsPerBlock: 'نقاط لكل شريحة',
  blockAmount: 'قيمة الشريحة (ج.م)',
  orderCount: 'نقاط على عدد الطلبات',
  pointsPerOrder: 'نقاط لكل طلب',
  nthMilestone: 'مكافأة كل طلب رقم',
  nthBonus: 'نقاط المكافأة',
  signupBonus: 'نقاط التسجيل (مرة واحدة)',
  referralBonus: 'نقاط الإحالة (أول طلب لصاحبه)',
  priceRanges: 'شرائح قيمة السلة',
  priceRangesEnabled: 'تفعيل شرائح قيمة السلة',
  priceRangeMin: 'من (ج.م)',
  priceRangeMax: 'إلى (ج.م)',
  priceRangePoints: 'النقاط',
  priceRangesHint: 'شرائح غير متداخلة على صافي الأكل. الشريحة الأخيرة بس ينفع تسيب حدها الأقصى مفتوح.',
  addPriceRange: 'إضافة شريحة',
  tiers: 'مستويات العملاء',
  tiersEmpty: 'مفيش مستويات. البرنامج بيشتغل من غيرهم عادي.',
  tiersHint: 'لازم مستوى أساسي يبدأ من 0 نقطة، وأكواد فريدة، ومضاعف بين 1 و 10.',
  addTier: 'إضافة مستوى',
  tierCode: 'الكود',
  tierNameAr: 'اسم المستوى (عربي)',
  tierNameEn: 'اسم المستوى (EN)',
  tierMin: 'الحد الأدنى (نقطة إجمالية)',
  tierMultiplier: 'مضاعف المستوى',
  streaks: 'سلسلة الطلبات',
  streaksEnabled: 'تفعيل سلسلة الطلبات',
  streakWindow: 'مدة النافذة (يوم)',
  streakGrace: 'فترة السماح (ساعة)',
  streaksHint: 'النافذة من 1 لـ 90 يوم، وفترة السماح من 0 لـ 168 ساعة.',
  milestones: 'محطات السلسلة',
  addMilestone: 'إضافة محطة',
  milestoneOrders: 'عدد الطلبات',
  milestoneBadgeAr: 'اسم الشارة (عربي)',
  milestoneBadgeEn: 'اسم الشارة (EN)',
  milestoneMultiplier: 'مضاعف المحطة',
  milestoneBonus: 'بونص المحطة',
  milestoneShield: 'درع حماية',
  openEnded: 'مفتوح',
  remove: 'حذف',
  save: 'حفظ',
  saved: 'تم حفظ البرنامج',
  statusSaved: 'تم تحديث حالة البرنامج',
  notConfigured: 'احفظ قواعد البرنامج الأول قبل التفعيل.',
  conflict: 'اتعدل من مكان تاني. بنعيد التحميل.',
  simulator: 'جرّب طلب',
  simSubtotal: 'قيمة الأكل (ج.م)',
  simDiscount: 'خصم المنتجات (ج.م)',
  simOrders: 'رقم الطلب عند العميل',
  simNet: 'صافي الأكل',
  simPoints: 'النقاط المكتسبة',
  simEgp: (v) => `بقيمة ${v} ج.م`,
  simMultiplier: 'مضاعف النقاط',
  simBreakdown: 'إزاي بتتحسب',
  simSpend: 'قيمة الطلب',
  simOrderPoints: 'لكل طلب',
  simNth: 'بونص الطلب رقم',
  simBracket: 'الشريحة',
  simMargin: 'الكاش باك الفعلي',
  filterAll: 'الكل',
  filterActive: 'نشطة',
  filterInactive: 'متوقفة',
  rewardDeleted: 'اتحذفت المكافأة',
  rewardsFilters: { all: 'الكل', active: 'نشطة', inactive: 'متوقفة' },
  issues: {
    names: 'اكتب اسم البرنامج بالعربي والإنجليزي (حتى 200 حرف).',
    pointValue: 'قيمة النقطة لازم تكون أكبر من 0 وحتى 1000.',
    minPoints: 'أقل رصيد للاستبدال لازم يكون 1 على الأقل.',
    maxDiscount: 'أقصى خصم لازم يكون أكبر من 0 وحتى 100.',
    expiry: 'مدة الانتهاء من 1 إلى 3650 يوم أو سيبها فاضية.',
    spendRatio: 'قاعدة قيمة الطلب محتاجة نقطة على الأقل وشريحة أكبر من 0.',
    orderCount: 'راجع قاعدة عدد الطلبات: المكافأة محتاجة رقم 2 أو أكتر ونقاط.',
    bonus: 'نقاط التسجيل والإحالة لا تقل عن 0.',
    priceRanges: 'شرائح الأسعار متداخلة أو ناقصة.',
    baseTier: 'لازم يكون فيه مستوى أساسي بصفر نقطة.',
    tierCodes: 'راجع المستويات: كود فريد لكل مستوى، اسم عربي، ومضاعف بين 1 و 10.',
    streakWindow: 'النافذة من 1 لـ 90 يوم، وفترة السماح من 0 لـ 168 ساعة.',
    streakMilestones: 'لازم محطة واحدة على الأقل لما السلسلة تكون مفعّلة، وعدد طلبات فريد، واسم شارة، ومضاعف من 1 لـ 10.',
    noRule: 'فعّل قاعدة كسب واحدة على الأقل قبل تشغيل البرنامج.',
  },
  rewardsAdd: 'إضافة مكافأة',
  rewardsEdit: 'تعديل المكافأة',
  rewardsEmpty: 'لسه مفيش مكافآت.',
  rewardTypes: {
    FreeMenuItem: 'صنف مجاني',
    FixedDiscountVoucher: 'خصم مبلغ ثابت',
    PercentageDiscountVoucher: 'خصم نسبة',
    FreeDeliveryVoucher: 'توصيل مجاني',
  },
  rewardType: 'نوع المكافأة',
  titleAr: 'العنوان بالعربي',
  titleEn: 'العنوان بالإنجليزي',
  descAr: 'الوصف بالعربي',
  descEn: 'الوصف بالإنجليزي',
  pointsCost: 'تكلفة النقاط',
  menuItem: 'الصنف',
  menuItemPick: 'اختار الصنف',
  discountAmount: 'قيمة الخصم (ج.م)',
  discountPercent: 'نسبة الخصم (%)',
  maxDiscountAmount: 'أقصى خصم (ج.م)',
  minOrder: 'أقل قيمة للطلب (ج.م)',
  validityDays: 'صلاحية القسيمة (يوم)',
  maxPerCustomer: 'أقصى استبدال للعميل',
  sortOrder: 'الترتيب',
  active: 'المكافأة مفعّلة',
  image: 'الصورة',
  imageHint: 'WebP أو PNG أو JPEG حتى 5 ميجا.',
  imageBad: 'الصورة لازم تكون WebP أو PNG أو JPEG وأقل من 5 ميجا.',
  imageFailed: 'فشل رفع الصورة. جرب تاني.',
  keepsImage: 'الصورة الحالية هتفضل.',
  points: 'نقطة',
  invalidReward: 'راجع الحقول: العنوان، التكلفة، وقيمة الخصم أو الصنف.',
  confirmDelete: 'اضغط تاني للحذف',
  rewardToggled: 'تم تحديث المكافأة',
  noLimit: 'بدون حد',
}

const en: LoyaltyCopy = {
  title: 'Loyalty program',
  subtitle: 'Points and rewards for your customers. Owner only.',
  ownerOnly: 'The loyalty program is only available to the restaurant owner.',
  enabled: 'Loyalty program is on',
  disabledHint: 'The program is off. Customers do not see points or rewards.',
  pointValue: (egp) => `100 pts = ${egp} EGP`,
  tabProgram: 'Program rules',
  tabRewards: 'Rewards',
  names: 'Program name',
  programNameAr: 'Name (Arabic)',
  programNameEn: 'Name (English)',
  guardrails: 'Redemption limits',
  currencyValuePerPoint: 'Value of one point (EGP)',
  currencyValueHint: 'Example: 0.10 means 100 points are worth 10 EGP.',
  minPointsToRedeem: 'Minimum balance to redeem (points)',
  maxDiscountPercent: 'Max discount from points (% of order)',
  maxDiscountHint: 'Between 0 and 100.',
  allowStacking: 'Allow a reward together with a coupon code',
  inactivityDays: 'Points expire after inactivity (days)',
  neverExpire: 'Points never expire',
  earning: 'How customers earn points',
  spendRatio: 'Points on order value',
  pointsPerBlock: 'Points per block',
  blockAmount: 'Block size (EGP)',
  orderCount: 'Points by number of orders',
  pointsPerOrder: 'Points per order',
  nthMilestone: 'Bonus on every Nth order',
  nthBonus: 'Bonus points',
  signupBonus: 'Signup bonus (once)',
  referralBonus: 'Referral bonus (friend first order)',
  priceRanges: 'Order-value brackets',
  priceRangesEnabled: 'Enable order-value brackets',
  priceRangeMin: 'From (EGP)',
  priceRangeMax: 'To (EGP)',
  priceRangePoints: 'Points',
  priceRangesHint: 'Non-overlapping brackets on net food spend. Only the last bracket may leave its top open.',
  addPriceRange: 'Add bracket',
  tiers: 'Customer tiers',
  tiersEmpty: 'No tiers. The program works fine without them.',
  tiersHint: 'A base tier at 0 points is required, codes must be unique, and the multiplier is between 1 and 10.',
  addTier: 'Add tier',
  tierCode: 'Code',
  tierNameAr: 'Tier name (Arabic)',
  tierNameEn: 'Tier name (English)',
  tierMin: 'Minimum lifetime points',
  tierMultiplier: 'Tier multiplier',
  streaks: 'Ordering streaks',
  streaksEnabled: 'Enable ordering streaks',
  streakWindow: 'Window (days)',
  streakGrace: 'Grace (hours)',
  streaksHint: 'The window is 1 to 90 days and grace is 0 to 168 hours.',
  milestones: 'Streak milestones',
  addMilestone: 'Add milestone',
  milestoneOrders: 'Orders in the streak',
  milestoneBadgeAr: 'Badge name (Arabic)',
  milestoneBadgeEn: 'Badge name (English)',
  milestoneMultiplier: 'Milestone multiplier',
  milestoneBonus: 'Milestone bonus',
  milestoneShield: 'Freeze shield',
  openEnded: 'Open',
  remove: 'Remove',
  save: 'Save',
  saved: 'Program saved',
  statusSaved: 'Program status updated',
  notConfigured: 'Save the program rules first, then turn it on.',
  conflict: 'Changed somewhere else. Reloading.',
  simulator: 'Try an order',
  simSubtotal: 'Food total (EGP)',
  simDiscount: 'Product discount (EGP)',
  simOrders: "Customer's order number",
  simNet: 'Net food spend',
  simPoints: 'Points earned',
  simEgp: (v) => `worth ${v} EGP`,
  simMultiplier: 'Points multiplier',
  simBreakdown: 'How it adds up',
  simSpend: 'Order value',
  simOrderPoints: 'Per order',
  simNth: 'Nth-order bonus',
  simBracket: 'Bracket',
  simMargin: 'Effective cashback',
  filterAll: 'All',
  filterActive: 'Active',
  filterInactive: 'Inactive',
  rewardDeleted: 'Reward deleted',
  rewardsFilters: { all: 'All', active: 'Active', inactive: 'Inactive' },
  issues: {
    names: 'Enter the program name in Arabic and English (up to 200 characters).',
    pointValue: 'Point value must be above 0 and up to 1000.',
    minPoints: 'Minimum balance must be at least 1.',
    maxDiscount: 'Max discount must be above 0 and up to 100.',
    expiry: 'Expiry is 1 to 3650 days, or leave it empty.',
    spendRatio: 'The order value rule needs at least 1 point and a block above 0.',
    orderCount: 'Check the order count rule: the milestone needs 2 or more and bonus points.',
    bonus: 'Signup and referral points cannot be negative.',
    priceRanges: 'Price ranges overlap or are incomplete.',
    baseTier: 'A base tier at 0 points is required.',
    tierCodes: 'Check the tiers: a unique code each, an Arabic name, and a multiplier between 1 and 10.',
    streakWindow: 'The window is 1 to 90 days and grace is 0 to 168 hours.',
    streakMilestones: 'At least one milestone is required while streaks are on, with a unique order count, a badge name, and a multiplier from 1 to 10.',
    noRule: 'Turn on at least one earning rule before enabling the program.',
  },
  rewardsAdd: 'Add reward',
  rewardsEdit: 'Edit reward',
  rewardsEmpty: 'No rewards yet.',
  rewardTypes: {
    FreeMenuItem: 'Free item',
    FixedDiscountVoucher: 'Fixed discount',
    PercentageDiscountVoucher: 'Percentage discount',
    FreeDeliveryVoucher: 'Free delivery',
  },
  rewardType: 'Reward type',
  titleAr: 'Title (Arabic)',
  titleEn: 'Title (English)',
  descAr: 'Description (Arabic)',
  descEn: 'Description (English)',
  pointsCost: 'Points cost',
  menuItem: 'Menu item',
  menuItemPick: 'Choose an item',
  discountAmount: 'Discount (EGP)',
  discountPercent: 'Discount (%)',
  maxDiscountAmount: 'Max discount (EGP)',
  minOrder: 'Minimum order (EGP)',
  validityDays: 'Voucher valid for (days)',
  maxPerCustomer: 'Max redemptions per customer',
  sortOrder: 'Sort order',
  active: 'Reward is active',
  image: 'Image',
  imageHint: 'WebP, PNG or JPEG up to 5 MB.',
  imageBad: 'The image must be WebP, PNG or JPEG and under 5 MB.',
  imageFailed: 'Image upload failed. Try again.',
  keepsImage: 'The current image stays.',
  points: 'pts',
  invalidReward: 'Check the fields: title, cost, and discount value or item.',
  confirmDelete: 'Tap again to delete',
  rewardToggled: 'Reward updated',
  noLimit: 'No limit',
}

export const loyaltyCopy: Record<Lang, LoyaltyCopy> = { ar, en }
