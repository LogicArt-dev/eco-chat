export type Lang = "ar" | "en";

export const LOGICART_GATEWAY_ERROR_AR =
  "تعذّر إتمام الطلب. البيانات سليمة، والمشكلة من جهتنا — جرّب مرة أخرى بعد دقيقة.";

export type UiCopy = {
  tagline: string;
  unknownAppNotice: (requestedApp: string) => string;
  newChat: string;
  chatsHeading: string;
  searchPlaceholder: string;
  searchLabel: string;
  noChatsFound: string;
  openSidebar: string;
  closeSidebar: string;
  renameChat: string;
  deleteChat: string;
  confirmDelete: string;
  save: string;
  cancel: string;
  clearChat: string;
  switchToLight: string;
  switchToDark: string;
  modeLogic: string;
  modeArt: string;
  modeToggleLabel: string;
  composerPlaceholder: string;
  composerLabel: string;
  composerHint: string;
  send: string;
  voiceStart: string;
  voiceStop: string;
  voiceListening: string;
  retry: string;
  dismiss: string;
  technicalDetails: string;
  copyMessage: string;
  copyCode: string;
  copied: string;
  regenerate: string;
  typing: string;
  messageListLabel: string;
  gatewayError: string;
  networkError: string;
  timeoutError: string;
  invalidResponseError: string;
  offlineBanner: string;
  installApp: string;
  installIOS: string;
  installIOSTitle: string;
  installIOSStep1: string;
  installIOSStep2: string;
  untitledChat: string;
};

const COPY: Record<Lang, UiCopy> = {
  ar: {
    tagline: "نبرهن، لا نعد.",
    unknownAppNotice: (requestedApp) =>
      `التطبيق «${requestedApp}» غير معروف، تم التحويل إلى LogicArt AI.`,
    newChat: "محادثة جديدة",
    chatsHeading: "المحادثات",
    searchPlaceholder: "ابحث في المحادثات...",
    searchLabel: "بحث في المحادثات",
    noChatsFound: "لا توجد محادثات مطابقة.",
    openSidebar: "فتح قائمة المحادثات",
    closeSidebar: "إغلاق قائمة المحادثات",
    renameChat: "إعادة تسمية",
    deleteChat: "حذف",
    confirmDelete: "تأكيد الحذف؟",
    save: "حفظ",
    cancel: "إلغاء",
    clearChat: "مسح المحادثة",
    switchToLight: "الوضع الفاتح",
    switchToDark: "الوضع الداكن",
    modeLogic: "Logic",
    modeArt: "Art",
    modeToggleLabel: "تبديل النمط بين Logic و Art",
    composerPlaceholder: "اكتب رسالتك هنا...",
    composerLabel: "رسالتك",
    composerHint: "Enter للإرسال · Shift+Enter لسطر جديد",
    send: "إرسال",
    voiceStart: "إدخال صوتي",
    voiceStop: "إيقاف التسجيل",
    voiceListening: "جاري الاستماع...",
    retry: "إعادة المحاولة",
    dismiss: "إغلاق",
    technicalDetails: "التفاصيل التقنية",
    copyMessage: "نسخ",
    copyCode: "نسخ الكود",
    copied: "تم النسخ",
    regenerate: "إعادة التوليد",
    typing: "جاري كتابة الرد...",
    messageListLabel: "سجل المحادثة",
    gatewayError: LOGICART_GATEWAY_ERROR_AR,
    networkError: LOGICART_GATEWAY_ERROR_AR,
    timeoutError: LOGICART_GATEWAY_ERROR_AR,
    invalidResponseError: LOGICART_GATEWAY_ERROR_AR,
    offlineBanner: "وضع عدم الاتصال — يتم عرض البيانات المحفوظة محلياً.",
    installApp: "تثبيت التطبيق",
    installIOS: "تثبيت على iOS",
    installIOSTitle: "تثبيت LogicArt AI على iPhone / iPad",
    installIOSStep1: "1. اضغط على زر المشاركة في شريط Safari.",
    installIOSStep2: "2. اختر «إضافة إلى الشاشة الرئيسية».",
    untitledChat: "محادثة جديدة",
  },
  en: {
    tagline: "We prove, we don't promise.",
    unknownAppNotice: (requestedApp) =>
      `Unknown app "${requestedApp}". Switched to LogicArt AI.`,
    newChat: "New chat",
    chatsHeading: "Conversations",
    searchPlaceholder: "Search chats...",
    searchLabel: "Search conversations",
    noChatsFound: "No matching conversations.",
    openSidebar: "Open conversations menu",
    closeSidebar: "Close conversations menu",
    renameChat: "Rename",
    deleteChat: "Delete",
    confirmDelete: "Delete?",
    save: "Save",
    cancel: "Cancel",
    clearChat: "Clear chat",
    switchToLight: "Light theme",
    switchToDark: "Dark theme",
    modeLogic: "Logic",
    modeArt: "Art",
    modeToggleLabel: "Switch between Logic and Art mode",
    composerPlaceholder: "Type your message...",
    composerLabel: "Your message",
    composerHint: "Enter to send · Shift+Enter for new line",
    send: "Send",
    voiceStart: "Voice input",
    voiceStop: "Stop recording",
    voiceListening: "Listening...",
    retry: "Retry",
    dismiss: "Dismiss",
    technicalDetails: "Technical details",
    copyMessage: "Copy",
    copyCode: "Copy code",
    copied: "Copied",
    regenerate: "Regenerate",
    typing: "Writing reply...",
    messageListLabel: "Chat messages",
    gatewayError: LOGICART_GATEWAY_ERROR_AR,
    networkError: LOGICART_GATEWAY_ERROR_AR,
    timeoutError: LOGICART_GATEWAY_ERROR_AR,
    invalidResponseError: LOGICART_GATEWAY_ERROR_AR,
    offlineBanner: "Offline mode — showing locally cached conversations.",
    installApp: "Install app",
    installIOS: "Install on iOS",
    installIOSTitle: "Install LogicArt AI on iPhone / iPad",
    installIOSStep1: "1. Tap the Share button in Safari.",
    installIOSStep2: "2. Select Add to Home Screen.",
    untitledChat: "New chat",
  },
};

export function getCopy(lang: Lang): UiCopy {
  return COPY[lang];
}
