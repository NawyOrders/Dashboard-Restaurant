import type { Lang } from '../i18n'

// Copy for the management screens, one block per module.
export type ManageCopy = {
  hubTitle: string
  hubSubtitle: string
  back: string
  save: string
  cancel: string
  delete: string
  confirmDelete: string
  edit: string
  loading: string
  loadError: string
  retry: string
  saveError: string
  noAccess: string
  saved: string
  deleted: string
  branches: {
    title: string
    subtitle: string
    add: string
    edit: string
    empty: string
    statuses: { Open: string; TemporarilyClosed: string }
    openNowAction: string
    closeBranchAction: string
    closedOutsideHours: string
    openNow: string
    primary: string
    inactive: string
    nameAr: string
    nameEn: string
    address: string
    phone: string
    latitude: string
    longitude: string
    status: string
    temporarilyClosedHint: string
    active: string
    makePrimary: string
    sortOrder: string
    hours: string
    closed: string
    opens: string
    closes: string
    from: string
    to: string
    nextDay: string
    days: Record<string, string>
    today: string
    invalid: string
    delivery: string
    deliverySub: string
    baseFee: string
    feePerKm: string
    maxRadius: string
    maxRadiusHint: string
    saveDelivery: string
  }
  payments: {
    title: string
    subtitle: string
    methods: Record<string, string>
    enabled: string
    needsProof: string
    proofLocked: string
    cashLocked: string
    nameAr: string
    nameEn: string
    account: string
    instructionsAr: string
    instructionsEn: string
    invalid: string
    save: string
  }
  staff: {
    title: string
    subtitle: string
    invite: string
    empty: string
    invitationsEmpty: string
    staffTab: string
    invitationsTab: string
    searchPlaceholder: string
    allStatuses: string
    fullName: string
    email: string
    phone: string
    role: string
    branches: string
    statuses: Record<'Active' | 'Inactive', string>
    invitationStatuses: Record<'Pending' | 'Expired' | 'Accepted' | 'Cancelled', string>
    resend: string
    resendWait: string
    resent: string
    cancelInvitation: string
    confirmCancelInvitation: string
    invitationCancelled: string
    invited: string
    emailTaken: string
    roleOrBranch: string
    changeRole: string
    editStaff: string
    staffUpdated: string
    invalid: string
    owner: string
    you: string
    deactivate: string
    confirmDeactivate: string
    deactivated: string
    reactivate: string
    reactivated: string
    editBranches: string
    branchesUpdated: string
    atLeastOneBranch: string
    expiresAt: string
  }
  menu: {
    title: string
    subtitle: string
    sections: string
    branchHint: string
    branchRequired: string
    unavailableInBranch: string
    availability: string
    available: string
    unavailable: string
    availabilitySaved: string
    availabilityError: string
  }
  categories: {
    title: string
    subtitle: string
    add: string
    addSub: string
    edit: string
    empty: string
    nameAr: string
    nameEn: string
    items: string
    subcategories: string
    noSubs: string
    moveUp: string
    moveDown: string
    inactive: string
    invalid: string
    hasChildren: string
  }
  items: {
    title: string
    subtitle: string
    add: string
    edit: string
    empty: string
    noCategories: string
    category: string
    nameAr: string
    nameEn: string
    descAr: string
    descEn: string
    price: string
    visible: string
    image: string
    removeImage: string
    sizes: string
    addSize: string
    sizeNameAr: string
    sizeNameEn: string
    sizeDefault: string
    sizesNote: string
    addOns: string
    addAddOn: string
    addOnNameAr: string
    addOnNameEn: string
    addOnPrice: string
    addOnActive: string
    remove: string
    addOnsLoading: string
    addOnsError: string
    descNote: string
    invalid: string
    uploadError: string
    hidden: string
  }
  addons: {
    title: string
    subtitle: string
    add: string
    edit: string
    empty: string
    noItems: string
    item: string
    nameAr: string
    nameEn: string
    price: string
    active: string
    inactive: string
    onlyActive: string
    invalid: string
    more: string
  }
  roles: {
    title: string
    subtitle: string
    add: string
    edit: string
    empty: string
    kinds: Record<string, string>
    staffCount: string
    permissionsCount: string
    name: string
    description: string
    permissions: string
    invalid: string
    protectedNote: string
    templates: string
    templatesBlank: string
    selectAll: string
    clearAll: string
    expandAll: string
    collapseAll: string
    searchPermissions: string
    noMatchingPermissions: string
    dependsOn: string
    permissionsRequired: string
  }
  offers: {
    title: string
    subtitle: string
    sections: string
    add: string
    edit: string
    empty: string
    all: string
    kinds: { SingleItem: string; Combo: string }
    statuses: { Active: string; Scheduled: string; Expired: string; Inactive: string }
    kind: string
    status: string
    titleAr: string
    titleEn: string
    descriptionAr: string
    descriptionEn: string
    image: string
    imageHint: string
    imageRequired: string
    priceTooHigh: string
    uploadError: string
    noPrice: string
    items: string
    addItem: string
    quantity: string
    price: string
    starts: string
    ends: string
    active: string
    notify: string
    invalid: string
    saves: string
    original: string
    toggled: string
    broadcast: string
    broadcastConfirm: string
    broadcastQueued: string
    broadcastScheduled: string
    broadcastCooldown: string
    broadcastNotActive: string
  }
  coupons: {
    title: string
    subtitle: string
    add: string
    edit: string
    empty: string
    all: string
    status: string
    statuses: { Scheduled: string; Active: string; Expired: string; Exhausted: string; Disabled: string }
    types: { Percentage: string; FixedAmount: string; FreeDelivery: string }
    code: string
    codeHint: string
    type: string
    value: string
    valuePercent: string
    valueAmount: string
    maxDiscount: string
    minOrder: string
    maxUses: string
    maxUsesPerCustomer: string
    unlimited: string
    firstOrderOnly: string
    starts: string
    ends: string
    active: string
    notify: string
    uses: string
    granted: string
    toggled: string
    invalid: string
    invalidCode: string
    codeTaken: string
    freeDelivery: string
    off: string
    upTo: string
    minimum: string
  }
}

const ar: ManageCopy = {
  hubTitle: 'الإدارة',
  hubSubtitle: 'أدوات إدارة المطعم',
  back: 'رجوع',
  save: 'حفظ',
  cancel: 'إلغاء',
  delete: 'حذف',
  confirmDelete: 'تأكيد الحذف',
  edit: 'تعديل',
  loading: 'جارٍ التحميل…',
  loadError: 'تعذر تحميل البيانات.',
  retry: 'إعادة المحاولة',
  saveError: 'تعذر الحفظ. راجع البيانات وحاول مرة أخرى.',
  noAccess: 'ليس لديك صلاحية لهذه الصفحة.',
  saved: 'تم الحفظ',
  deleted: 'تم الحذف',
  branches: {
    title: 'الفروع',
    subtitle: 'الفروع وساعات العمل ورسوم التوصيل',
    add: 'إضافة فرع',
    edit: 'تعديل الفرع',
    empty: 'لا توجد فروع بعد.',
    statuses: { Open: 'مفتوح', TemporarilyClosed: 'مغلق مؤقتاً' },
    openNowAction: 'فتح الفرع الآن',
    closeBranchAction: 'إغلاق الفرع',
    closedOutsideHours: 'مغلق الآن (خارج أوقات العمل)',
    openNow: 'مفتوح الآن',
    primary: 'الفرع الرئيسي',
    inactive: 'غير مفعل',
    nameAr: 'الاسم بالعربية',
    nameEn: 'الاسم بالإنجليزية',
    address: 'العنوان',
    phone: 'الهاتف',
    latitude: 'خط العرض',
    longitude: 'خط الطول',
    status: 'الحالة',
    temporarilyClosedHint: 'الحالة «مغلق مؤقتاً» تُبقي الفرع مغلقاً حتى أثناء أوقات العمل.',
    active: 'الفرع مفعل',
    makePrimary: 'جعله الفرع الرئيسي',
    sortOrder: 'الترتيب',
    hours: 'ساعات العمل',
    closed: 'مغلق',
    opens: 'يفتح',
    closes: 'يغلق',
    from: 'من',
    to: 'إلى',
    nextDay: 'اليوم التالي',
    days: { Sunday: 'الأحد', Monday: 'الاثنين', Tuesday: 'الثلاثاء', Wednesday: 'الأربعاء', Thursday: 'الخميس', Friday: 'الجمعة', Saturday: 'السبت' },
    today: 'اليوم',
    invalid: 'تحقق من الحقول: الأسماء والعنوان وساعات العمل.',
    delivery: 'رسوم التوصيل',
    deliverySub: 'تنطبق على كل الفروع',
    baseFee: 'رسوم التوصيل الأساسية',
    feePerKm: 'رسوم لكل كيلومتر',
    maxRadius: 'أقصى نطاق توصيل (كم)',
    maxRadiusHint: 'اتركه فارغاً لعدم وضع حد',
    saveDelivery: 'حفظ رسوم التوصيل',
  },
  payments: {
    title: 'وسائل الدفع',
    subtitle: 'فعّل وسائل الدفع واضبط الحساب والتعليمات للعميل',
    methods: { Cash: 'الدفع عند الاستلام', InstaPay: 'إنستا باي', MobileWallet: 'المحفظة الإلكترونية' },
    enabled: 'مفعلة',
    needsProof: 'تتطلب إثبات الدفع',
    proofLocked: 'الدفع الإلكتروني يتطلب إثباتاً دائماً',
    cashLocked: 'الدفع النقدي مفعل دائماً ولا يتطلب حساباً',
    nameAr: 'الاسم بالعربية',
    nameEn: 'الاسم بالإنجليزية',
    account: 'رقم الحساب أو المحفظة',
    instructionsAr: 'تعليمات العميل بالعربية',
    instructionsEn: 'تعليمات العميل بالإنجليزية',
    invalid: 'تحقق من الحقول: الأسماء مطلوبة والتعليمات حتى 500 حرف.',
    save: 'حفظ الوسيلة',
  },
  staff: {
    title: 'الموظفون والدعوات',
    subtitle: 'أدر فريق المطعم والدعوات المرسلة (للمالك فقط)',
    invite: 'دعوة موظف',
    empty: 'لا يوجد موظفون مطابقون.',
    invitationsEmpty: 'لا توجد دعوات مطابقة.',
    staffTab: 'الموظفون',
    invitationsTab: 'الدعوات',
    searchPlaceholder: 'ابحث بالاسم أو البريد الإلكتروني…',
    allStatuses: 'كل الحالات',
    fullName: 'الاسم الكامل',
    email: 'البريد الإلكتروني',
    phone: 'الهاتف',
    role: 'الدور',
    branches: 'الفروع',
    statuses: { Active: 'نشط', Inactive: 'غير نشط' },
    invitationStatuses: { Pending: 'معلقة', Expired: 'منتهية الصلاحية', Accepted: 'مقبولة', Cancelled: 'ملغاة' },
    resend: 'إعادة إرسال الدعوة',
    resendWait: 'إعادة الإرسال خلال',
    resent: 'تمت إعادة إرسال الدعوة',
    cancelInvitation: 'إلغاء الدعوة',
    confirmCancelInvitation: 'تأكيد الإلغاء',
    invitationCancelled: 'تم إلغاء الدعوة',
    invited: 'تم إرسال الدعوة',
    emailTaken: 'في موظف مسجل بنفس الإيميل ده بالفعل.',
    roleOrBranch: 'راجع الدور والفروع المختارة للموظف.',
    changeRole: 'تغيير الدور',
    editStaff: 'تعديل بيانات الموظف',
    staffUpdated: 'تم تحديث بيانات الموظف وإلغاء جلساته النشطة',
    invalid: 'تحقق من الحقول: الاسم والبريد صحيحان واختر الدور وفرعاً واحداً على الأقل.',
    owner: 'المالك',
    you: 'أنت',
    deactivate: 'تعطيل الحساب',
    confirmDeactivate: 'تأكيد التعطيل',
    deactivated: 'تم تعطيل حساب الموظف',
    reactivate: 'إعادة تفعيل',
    reactivated: 'تمت إعادة تفعيل الحساب',
    editBranches: 'تعديل الفروع',
    branchesUpdated: 'تم تحديث الفروع',
    atLeastOneBranch: 'اختر فرعاً واحداً على الأقل',
    expiresAt: 'تنتهي في',
  },
  menu: {
    title: 'إدارة القائمة',
    subtitle: 'الأصناف والأقسام والإضافات في مكان واحد',
    sections: 'أقسام إدارة القائمة',
    branchHint: 'توفّر الأصناف يتبع الفرع المحدد',
    branchRequired: 'اختر فرعاً لعرض توفّر الأصناف وتعديله',
    unavailableInBranch: 'غير متوفر في هذا الفرع',
    availability: 'توفّر الصنف في الفرع',
    available: 'متوفر',
    unavailable: 'غير متوفر',
    availabilitySaved: 'تم تحديث توفّر الصنف',
    availabilityError: 'تعذّر تحديث توفّر الصنف. حاول مرة أخرى.',
  },
  categories: {
    title: 'أقسام القائمة',
    subtitle: 'أنشئ أقسام القائمة وأقسامها الفرعية ورتّبها',
    add: 'إضافة قسم',
    addSub: 'إضافة قسم فرعي',
    edit: 'تعديل القسم',
    empty: 'لا توجد أقسام بعد. أضف أول قسم.',
    nameAr: 'الاسم بالعربية',
    nameEn: 'الاسم بالإنجليزية',
    items: 'صنف',
    subcategories: 'الأقسام الفرعية',
    noSubs: 'لا توجد أقسام فرعية',
    moveUp: 'تحريك لأعلى',
    moveDown: 'تحريك لأسفل',
    inactive: 'غير نشط',
    invalid: 'الاسم بالعربية والإنجليزية مطلوب (حتى 200 حرف).',
    hasChildren: 'احذف الأقسام الفرعية أولاً.',
  },
  items: {
    title: 'أصناف القائمة',
    subtitle: 'أضف أصناف القائمة وعدّل بياناتها وأسعارها',
    add: 'إضافة صنف',
    edit: 'تعديل الصنف',
    empty: 'لا توجد أصناف بعد.',
    noCategories: 'أضف قسماً أولاً من شاشة أقسام القائمة.',
    category: 'القسم',
    nameAr: 'الاسم بالعربية',
    nameEn: 'الاسم بالإنجليزية',
    descAr: 'الوصف بالعربية',
    descEn: 'الوصف بالإنجليزية',
    price: 'السعر الأساسي',
    visible: 'ظاهر للعملاء',
    image: 'صورة الصنف',
    removeImage: 'حذف الصورة',
    sizes: 'الأحجام',
    addSize: 'إضافة حجم',
    sizeNameAr: 'اسم الحجم بالعربية',
    sizeNameEn: 'اسم الحجم بالإنجليزية',
    sizeDefault: 'افتراضي',
    sizesNote: 'الأحجام الحالية تبقى كما هي عند التعديل.',
    addOns: 'إضافات هذا الصنف',
    addAddOn: 'إضافة خيار',
    addOnNameAr: 'اسم الإضافة بالعربية',
    addOnNameEn: 'اسم الإضافة بالإنجليزية',
    addOnPrice: 'سعر الإضافة',
    addOnActive: 'نشطة',
    remove: 'إزالة',
    addOnsLoading: 'جارٍ تحميل الإضافات…',
    addOnsError: 'تعذّر تحميل إضافات الصنف. عند الحفظ تبقى الإضافات الحالية دون تغيير.',
    descNote: 'الخادم لا يرسل الوصف مع القائمة، لذلك الحفظ يستبدل الوصف بما تكتبه هنا.',
    invalid: 'اختر القسم، واكتب الاسمين بالعربية والإنجليزية وسعراً صحيحاً، وأحجاماً صحيحة بدون تكرار.',
    uploadError: 'تعذّر رفع الصورة. استخدم JPEG أو PNG أو WebP.',
    hidden: 'مخفي',
  },
  addons: {
    title: 'إضافات الأصناف',
    subtitle: 'أنشئ إضافات اختيارية بسعر لكل صنف، زي الجبنة الزيادة أو الصوص',
    add: 'إضافة إضافة',
    edit: 'تعديل الإضافة',
    empty: 'لا توجد إضافات بعد.',
    noItems: 'أضف صنفاً أولاً من شاشة أصناف القائمة.',
    item: 'الصنف',
    nameAr: 'الاسم بالعربية',
    nameEn: 'الاسم بالإنجليزية',
    price: 'السعر',
    active: 'نشطة',
    inactive: 'غير نشطة',
    onlyActive: 'النشطة فقط',
    invalid: 'اختر الصنف، واكتب الاسمين بالعربية والإنجليزية وسعراً صحيحاً.',
    more: 'عرض المزيد',
  },
  roles: {
    title: 'الأدوار والصلاحيات',
    subtitle: 'أنشئ أدواراً مخصصة وحدد صلاحيات كل دور (للمالك فقط)',
    add: 'إضافة دور',
    edit: 'تعديل الدور',
    empty: 'لا توجد أدوار.',
    kinds: { Owner: 'المالك', Seeded: 'أساسي', Custom: 'مخصص' },
    staffCount: 'موظفون',
    permissionsCount: 'صلاحية',
    name: 'اسم الدور',
    description: 'الوصف',
    permissions: 'الصلاحيات',
    invalid: 'اسم الدور مطلوب (حتى 100 حرف) والوصف حتى 500 حرف.',
    protectedNote: 'هذا دور محمي ولا يمكن تعديله.',
    templates: 'ابدأ من قالب',
    templatesBlank: 'ابدأ من الصفر',
    selectAll: 'تحديد الكل',
    clearAll: 'مسح الكل',
    expandAll: 'توسيع الكل',
    collapseAll: 'طي الكل',
    searchPermissions: 'ابحث في الصلاحيات…',
    noMatchingPermissions: 'لا توجد صلاحيات مطابقة للبحث.',
    dependsOn: 'يتطلب',
    permissionsRequired: 'اختر صلاحية واحدة على الأقل.',
  },
  offers: {
    title: 'العروض',
    subtitle: 'عروض الأصناف والكومبو',
    sections: 'أقسام العروض',
    add: 'إضافة عرض',
    edit: 'تعديل العرض',
    empty: 'لا توجد عروض بعد.',
    all: 'الكل',
    kinds: { SingleItem: 'صنف واحد', Combo: 'كومبو' },
    statuses: { Active: 'نشط', Scheduled: 'مجدول', Expired: 'منتهي', Inactive: 'متوقف' },
    kind: 'النوع',
    status: 'الحالة',
    titleAr: 'العنوان بالعربية',
    titleEn: 'العنوان بالإنجليزية',
    descriptionAr: 'الوصف بالعربية',
    descriptionEn: 'الوصف بالإنجليزية',
    image: 'صورة العرض',
    imageHint: 'JPEG أو PNG أو WebP حتى 5 ميجابايت',
    imageRequired: 'اختر صورة للعرض.',
    priceTooHigh: 'سعر العرض لازم يكون أقل من السعر الأصلي ({original} ج.م).',
    uploadError: 'تعذر رفع الصورة.',
    noPrice: 'الصنف ده ملوش سعر. اختار صنف بسعر أو حجم محدد.',
    items: 'الأصناف',
    addItem: 'إضافة صنف',
    quantity: 'الكمية',
    price: 'سعر العرض',
    starts: 'يبدأ في',
    ends: 'ينتهي في',
    active: 'العرض مفعل',
    notify: 'إشعار العملاء',
    invalid: 'تحقق من الحقول: السعر وتواريخ العرض والأصناف.',
    saves: 'توفير',
    original: 'السعر الأصلي',
    toggled: 'تم تحديث حالة العرض',
    broadcast: 'بث حملة إشعارات',
    broadcastConfirm: 'تأكيد البث؟',
    broadcastQueued: 'الحملة اتسجلت وهتتبعت دلوقتي بالبش والإشعارات داخل التطبيق!',
    broadcastScheduled: 'ساعات الهدوء شغالة (11 مساءً - 9 صباحًا) - الحملة مجدولة على الساعة 9 صباحًا.',
    broadcastCooldown: 'العرض ده اتبعتله حملة خلال آخر 24 ساعة.',
    broadcastNotActive: 'العرض مش نشط أو خارج ميعاده، فمش ممكن بثه.',
  },
  coupons: {
    title: 'الكوبونات',
    subtitle: 'أكواد الخصم اللي العميل بيكتبها في السلة',
    add: 'إضافة كوبون',
    edit: 'تعديل الكوبون',
    empty: 'لا توجد كوبونات بعد.',
    all: 'الكل',
    status: 'الحالة',
    statuses: { Scheduled: 'مجدول', Active: 'نشط', Expired: 'منتهي', Exhausted: 'استُنفد', Disabled: 'متوقف' },
    types: { Percentage: 'نسبة مئوية', FixedAmount: 'مبلغ ثابت', FreeDelivery: 'توصيل مجاني' },
    code: 'الكود',
    codeHint: 'حروف إنجليزية وأرقام، من 3 إلى 32 حرف. العميل بيكتبه في السلة.',
    type: 'نوع الخصم',
    value: 'قيمة الخصم',
    valuePercent: 'النسبة (%)',
    valueAmount: 'المبلغ (ج.م)',
    maxDiscount: 'أقصى خصم (ج.م)',
    minOrder: 'أقل قيمة للطلب (ج.م)',
    maxUses: 'أقصى عدد استخدامات',
    maxUsesPerCustomer: 'أقصى استخدامات لكل عميل',
    unlimited: 'من غير حد',
    firstOrderOnly: 'للطلب الأول فقط',
    starts: 'يبدأ في',
    ends: 'ينتهي في',
    active: 'الكوبون مفعل',
    notify: 'إشعار العملاء',
    uses: 'الاستخدامات',
    granted: 'إجمالي الخصم',
    toggled: 'تم تحديث حالة الكوبون',
    invalid: 'تحقق من الحقول: الكود والعناوين وقيمة الخصم والتواريخ.',
    invalidCode: 'الكود لازم يكون حروف إنجليزية وأرقام من 3 إلى 32 حرف.',
    codeTaken: 'الكود ده موجود قبل كده.',
    freeDelivery: 'توصيل مجاني',
    off: 'خصم',
    upTo: 'حتى',
    minimum: 'لطلبات من',
  },
}

const en: ManageCopy = {
  hubTitle: 'Management',
  hubSubtitle: 'Tools to run the restaurant',
  back: 'Back',
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  confirmDelete: 'Confirm delete',
  edit: 'Edit',
  loading: 'Loading…',
  loadError: 'Could not load the data.',
  retry: 'Retry',
  saveError: 'Could not save. Check the fields and try again.',
  noAccess: 'You do not have access to this page.',
  saved: 'Saved',
  deleted: 'Deleted',
  branches: {
    title: 'Branches',
    subtitle: 'Branches, working hours and delivery fees',
    add: 'Add branch',
    edit: 'Edit branch',
    empty: 'No branches yet.',
    statuses: { Open: 'Open', TemporarilyClosed: 'Temporarily closed' },
    openNowAction: 'Open branch now',
    closeBranchAction: 'Close branch',
    closedOutsideHours: 'Closed now (outside hours)',
    openNow: 'Open now',
    primary: 'Primary branch',
    inactive: 'Inactive',
    nameAr: 'Name (Arabic)',
    nameEn: 'Name (English)',
    address: 'Address',
    phone: 'Phone',
    latitude: 'Latitude',
    longitude: 'Longitude',
    status: 'Status',
    temporarilyClosedHint: 'Temporarily closed keeps the branch closed even during open working hours.',
    active: 'Branch is active',
    makePrimary: 'Make primary branch',
    sortOrder: 'Sort order',
    hours: 'Working hours',
    closed: 'Closed',
    opens: 'Opens',
    closes: 'Closes',
    from: 'From',
    to: 'To',
    nextDay: 'Next day',
    days: { Sunday: 'Sunday', Monday: 'Monday', Tuesday: 'Tuesday', Wednesday: 'Wednesday', Thursday: 'Thursday', Friday: 'Friday', Saturday: 'Saturday' },
    today: 'Today',
    invalid: 'Check the fields: names, address and working hours.',
    delivery: 'Delivery fees',
    deliverySub: 'Applies to all branches',
    baseFee: 'Base delivery fee',
    feePerKm: 'Fee per km',
    maxRadius: 'Max delivery radius (km)',
    maxRadiusHint: 'Leave empty for no limit',
    saveDelivery: 'Save delivery fees',
  },
  payments: {
    title: 'Payment methods',
    subtitle: 'Turn payment methods on and set the account and customer instructions',
    methods: { Cash: 'Cash on delivery', InstaPay: 'InstaPay', MobileWallet: 'Mobile wallet' },
    enabled: 'Enabled',
    needsProof: 'Requires payment proof',
    proofLocked: 'Electronic payments always require proof',
    cashLocked: 'Cash is always on and needs no account',
    nameAr: 'Name (Arabic)',
    nameEn: 'Name (English)',
    account: 'Account or wallet number',
    instructionsAr: 'Customer instructions (Arabic)',
    instructionsEn: 'Customer instructions (English)',
    invalid: 'Check the fields: names are required and instructions are up to 500 characters.',
    save: 'Save method',
  },
  staff: {
    title: 'Staff & invitations',
    subtitle: 'Manage team members and sent invitations (Owner only)',
    invite: 'Invite staff',
    empty: 'No matching staff members.',
    invitationsEmpty: 'No matching invitations.',
    staffTab: 'Staff members',
    invitationsTab: 'Invitations',
    searchPlaceholder: 'Search by name or email…',
    allStatuses: 'All statuses',
    fullName: 'Full name',
    email: 'Email',
    phone: 'Phone',
    role: 'Role',
    branches: 'Branches',
    statuses: { Active: 'Active', Inactive: 'Inactive' },
    invitationStatuses: { Pending: 'Pending', Expired: 'Expired', Accepted: 'Accepted', Cancelled: 'Cancelled' },
    resend: 'Resend invitation',
    resendWait: 'Resend in',
    resent: 'Invitation resent',
    cancelInvitation: 'Cancel invitation',
    confirmCancelInvitation: 'Confirm cancel',
    invitationCancelled: 'Invitation cancelled',
    invited: 'Invitation sent',
    emailTaken: 'A staff member already uses this email.',
    roleOrBranch: 'Check the selected role and branches.',
    changeRole: 'Change role',
    editStaff: 'Edit staff member',
    staffUpdated: 'Staff updated and active sessions revoked',
    invalid: 'Check the fields: valid name and email, pick a role and at least one branch.',
    owner: 'Owner',
    you: 'You',
    deactivate: 'Deactivate',
    confirmDeactivate: 'Confirm deactivate',
    deactivated: 'Staff member deactivated',
    reactivate: 'Reactivate',
    reactivated: 'Staff account reactivated',
    editBranches: 'Edit branches',
    branchesUpdated: 'Branches updated',
    atLeastOneBranch: 'Select at least one branch',
    expiresAt: 'Expires',
  },
  menu: {
    title: 'Menu management',
    subtitle: 'Items, categories and add-ons in one place',
    sections: 'Menu management sections',
    branchHint: 'Item availability follows the selected branch',
    branchRequired: 'Choose a branch to see and change item availability',
    unavailableInBranch: 'Unavailable in this branch',
    availability: 'Available in this branch',
    available: 'Available',
    unavailable: 'Unavailable',
    availabilitySaved: 'Item availability updated',
    availabilityError: 'Could not update item availability. Try again.',
  },
  categories: {
    title: 'Menu categories',
    subtitle: 'Create menu categories and subcategories and put them in order',
    add: 'Add category',
    addSub: 'Add subcategory',
    edit: 'Edit category',
    empty: 'No categories yet. Add the first one.',
    nameAr: 'Arabic name',
    nameEn: 'English name',
    items: 'items',
    subcategories: 'Subcategories',
    noSubs: 'No subcategories',
    moveUp: 'Move up',
    moveDown: 'Move down',
    inactive: 'Inactive',
    invalid: 'Arabic and English names are required (up to 200 characters).',
    hasChildren: 'Delete its subcategories first.',
  },
  items: {
    title: 'Menu items',
    subtitle: 'Add menu items and edit their details and prices',
    add: 'Add item',
    edit: 'Edit item',
    empty: 'No items yet.',
    noCategories: 'Add a category first from the Menu categories screen.',
    category: 'Category',
    nameAr: 'Arabic name',
    nameEn: 'English name',
    descAr: 'Arabic description',
    descEn: 'English description',
    price: 'Base price',
    visible: 'Visible to customers',
    image: 'Item image',
    removeImage: 'Remove image',
    sizes: 'Sizes',
    addSize: 'Add size',
    sizeNameAr: 'Size name (Arabic)',
    sizeNameEn: 'Size name (English)',
    sizeDefault: 'Default',
    sizesNote: 'Existing sizes stay as they are when you edit.',
    addOns: 'Add-ons for this item',
    addAddOn: 'Add add-on',
    addOnNameAr: 'Add-on name (Arabic)',
    addOnNameEn: 'Add-on name (English)',
    addOnPrice: 'Add-on price',
    addOnActive: 'Active',
    remove: 'Remove',
    addOnsLoading: 'Loading add-ons…',
    addOnsError: 'Could not load this item’s add-ons. Saving keeps the existing ones unchanged.',
    descNote: 'The server does not send descriptions with the menu list, so saving replaces them with what you type here.',
    invalid: 'Pick a category, write both names and a valid price, and use valid sizes without duplicates.',
    uploadError: 'Could not upload the image. Use JPEG, PNG or WebP.',
    hidden: 'Hidden',
  },
  addons: {
    title: 'Item add-ons',
    subtitle: 'Create optional priced add-ons per item, like extra cheese or a sauce',
    add: 'Add add-on',
    edit: 'Edit add-on',
    empty: 'No add-ons yet.',
    noItems: 'Add an item first from the Menu items screen.',
    item: 'Item',
    nameAr: 'Arabic name',
    nameEn: 'English name',
    price: 'Price',
    active: 'Active',
    inactive: 'Inactive',
    onlyActive: 'Active only',
    invalid: 'Pick an item, write both names and a valid price.',
    more: 'Show more',
  },
  roles: {
    title: 'Roles and permissions',
    subtitle: 'Create custom roles and choose what each role can do (Owner only)',
    add: 'Add role',
    edit: 'Edit role',
    empty: 'No roles.',
    kinds: { Owner: 'Owner', Seeded: 'Built in', Custom: 'Custom' },
    staffCount: 'staff',
    permissionsCount: 'permissions',
    name: 'Role name',
    description: 'Description',
    permissions: 'Permissions',
    invalid: 'Role name is required (up to 100 characters) and the description up to 500.',
    protectedNote: 'This is a protected role and cannot be changed.',
    templates: 'Start from a template',
    templatesBlank: 'Start blank',
    selectAll: 'Select all',
    clearAll: 'Clear all',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    searchPermissions: 'Search permissions…',
    noMatchingPermissions: 'No matching permissions.',
    dependsOn: 'Requires',
    permissionsRequired: 'Select at least one permission.',
  },
  offers: {
    title: 'Offers',
    sections: 'Offer sections',
    subtitle: 'Single-item offers and combos',
    add: 'Add offer',
    edit: 'Edit offer',
    empty: 'No offers yet.',
    all: 'All',
    kinds: { SingleItem: 'Single item', Combo: 'Combo' },
    statuses: { Active: 'Active', Scheduled: 'Scheduled', Expired: 'Expired', Inactive: 'Inactive' },
    kind: 'Type',
    status: 'Status',
    titleAr: 'Title (Arabic)',
    titleEn: 'Title (English)',
    descriptionAr: 'Description (Arabic)',
    descriptionEn: 'Description (English)',
    image: 'Offer image',
    imageHint: 'JPEG, PNG or WebP up to 5 MB',
    imageRequired: 'Choose an image for the offer.',
    priceTooHigh: 'The offer price must be below the original price ({original} EGP).',
    uploadError: 'Could not upload the image.',
    noPrice: 'This item has no price. Pick an item with a price or a specific size.',
    items: 'Items',
    addItem: 'Add item',
    quantity: 'Qty',
    price: 'Offer price',
    starts: 'Starts',
    ends: 'Ends',
    active: 'Offer is active',
    notify: 'Notify customers',
    invalid: 'Check the fields: price, offer dates and items.',
    saves: 'Save',
    original: 'Original price',
    toggled: 'Offer status updated',
    broadcast: 'Broadcast push campaign',
    broadcastConfirm: 'Confirm broadcast?',
    broadcastQueued: 'Campaign queued for immediate push + in-app broadcast!',
    broadcastScheduled: 'Quiet Hours active (23:00-09:00) - campaign scheduled for 09:00 local time.',
    broadcastCooldown: 'Already broadcast within the last 24 hours.',
    broadcastNotActive: 'Offer is not active or is outside its window, so it cannot be broadcast.',
  },
  coupons: {
    title: 'Coupons',
    subtitle: 'Discount codes customers enter in the cart',
    add: 'Add coupon',
    edit: 'Edit coupon',
    empty: 'No coupons yet.',
    all: 'All',
    status: 'Status',
    statuses: { Scheduled: 'Scheduled', Active: 'Active', Expired: 'Expired', Exhausted: 'Used up', Disabled: 'Disabled' },
    types: { Percentage: 'Percentage', FixedAmount: 'Fixed amount', FreeDelivery: 'Free delivery' },
    code: 'Code',
    codeHint: 'Letters and numbers, 3 to 32 characters. Customers type it in the cart.',
    type: 'Discount type',
    value: 'Discount value',
    valuePercent: 'Percent (%)',
    valueAmount: 'Amount (EGP)',
    maxDiscount: 'Max discount (EGP)',
    minOrder: 'Minimum order (EGP)',
    maxUses: 'Max total uses',
    maxUsesPerCustomer: 'Max uses per customer',
    unlimited: 'No limit',
    firstOrderOnly: 'First order only',
    starts: 'Starts',
    ends: 'Ends',
    active: 'Coupon is active',
    notify: 'Notify customers',
    uses: 'Uses',
    granted: 'Total discount',
    toggled: 'Coupon status updated',
    invalid: 'Check the fields: code, titles, discount value and dates.',
    invalidCode: 'The code must be 3 to 32 letters or numbers.',
    codeTaken: 'That code already exists.',
    freeDelivery: 'Free delivery',
    off: 'off',
    upTo: 'up to',
    minimum: 'on orders from',
  },
}

export const manageCopy: Record<Lang, ManageCopy> = { ar, en }
