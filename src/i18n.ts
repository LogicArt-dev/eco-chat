export type Lang = "ar" | "en";

export const LOGICART_GATEWAY_ERROR_AR =
  "تعذّر إتمام الطلب. البيانات سليمة، والمشكلة من جهتنا — جرّب مرة أخرى بعد دقيقة.";

export type UiCopy = {
  brandName: string;
  tagline: string;
  welcomeGreeting: string;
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
  save: string;
  cancel: string;
  clearChat: string;
  modeLogic: string;
  modeArt: string;
  modeToggleLabel: string;
  modeBadgeLogic: string;
  modeBadgeArt: string;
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
  editMessage: string;
  copyCode: string;
  copied: string;
  regenerate: string;
  aboutLabel: string;
  aboutTagline: string;
  aboutVersionLabel: string;
  typing: string;
  messageListLabel: string;
  gatewayError: string;
  offlineBanner: string;
  installApp: string;
  installIOS: string;
  installIOSTitle: string;
  installIOSStep1: string;
  installIOSStep2: string;
  untitledChat: string;
  quickPromptsLabel: string;
};

const COPY: Record<Lang, UiCopy> = {
  ar: {
    brandName: "رفيق Rafeeq",
    tagline: "LogicArt — هندسة الفن.. وإبداع التكنولوجيا",
    welcomeGreeting: "أهلاً بك مع رفيق",
    unknownAppNotice: (requestedApp) =>
      `التطبيق «${requestedApp}» غير مسجّل، تم التحويل إلى المساعد الافتراضي.`,
    newChat: "محادثة جديدة",
    chatsHeading: "المحادثات",
    searchPlaceholder: "ابحث في المحادثات...",
    searchLabel: "بحث في المحادثات",
    noChatsFound: "لا توجد محادثات مطابقة.",
    openSidebar: "فتح قائمة المحادثات",
    closeSidebar: "إغلاق قائمة المحادثات",
    renameChat: "إعادة تسمية",
    deleteChat: "حذف",
    save: "حفظ",
    cancel: "إلغاء",
    clearChat: "مسح المحادثة",
    modeLogic: "وضع Logic",
    modeArt: "وضع Art",
    modeToggleLabel: "تبديل النمط بين وضع Logic ووضع Art",
    modeBadgeLogic: "Logic · دقة ومنطق",
    modeBadgeArt: "Art · إبداع وابتكار",
    composerPlaceholder: "اكتب رسالتك إلى رفيق...",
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
    editMessage: "تعديل",
    copyCode: "نسخ الكود",
    copied: "تم النسخ",
    regenerate: "إعادة التوليد",
    aboutLabel: "عن التطبيق",
    aboutTagline: "هندسة الفن.. وإبداع التكنولوجيا.",
    aboutVersionLabel: "الإصدار",
    typing: "رفيق يكتب...",
    messageListLabel: "سجل المحادثة",
    gatewayError: LOGICART_GATEWAY_ERROR_AR,
    offlineBanner: "وضع عدم الاتصال — يتم عرض المحادثات المحفوظة محلياً.",
    installApp: "تثبيت التطبيق",
    installIOS: "تثبيت على iOS",
    installIOSTitle: "تثبيت رفيق Rafeeq على iPhone / iPad",
    installIOSStep1: "1. اضغط على زر المشاركة في شريط Safari.",
    installIOSStep2: "2. اختر «إضافة إلى الشاشة الرئيسية».",
    untitledChat: "محادثة جديدة",
    quickPromptsLabel: "اقتراحات سريعة",
  },
  en: {
    brandName: "رفيق Rafeeq",
    tagline: "LogicArt — Engineering Art & Tech Innovation",
    welcomeGreeting: "Welcome to Rafeeq",
    unknownAppNotice: (requestedApp) =>
      `Unknown app "${requestedApp}". Switched to the default assistant.`,
    newChat: "New chat",
    chatsHeading: "Conversations",
    searchPlaceholder: "Search chats...",
    searchLabel: "Search conversations",
    noChatsFound: "No matching conversations.",
    openSidebar: "Open conversations menu",
    closeSidebar: "Close conversations menu",
    renameChat: "Rename",
    deleteChat: "Delete",
    save: "Save",
    cancel: "Cancel",
    clearChat: "Clear chat",
    modeLogic: "Logic",
    modeArt: "Art",
    modeToggleLabel: "Switch between Logic and Art mode",
    modeBadgeLogic: "Logic · Clarity & Code",
    modeBadgeArt: "Art · Creative Flow",
    composerPlaceholder: "Message Rafeeq...",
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
    editMessage: "Edit",
    copyCode: "Copy code",
    copied: "Copied",
    regenerate: "Regenerate",
    aboutLabel: "About",
    aboutTagline: "هندسة الفن.. وإبداع التكنولوجيا.",
    aboutVersionLabel: "Version",
    typing: "Rafeeq is typing...",
    messageListLabel: "Chat messages",
    gatewayError: LOGICART_GATEWAY_ERROR_AR,
    offlineBanner: "Offline mode — showing locally cached conversations.",
    installApp: "Install app",
    installIOS: "Install on iOS",
    installIOSTitle: "Install Rafeeq on iPhone / iPad",
    installIOSStep1: "1. Tap the Share button in Safari.",
    installIOSStep2: "2. Select Add to Home Screen.",
    untitledChat: "New chat",
    quickPromptsLabel: "Quick suggestions",
  },
};

export function getCopy(lang: Lang): UiCopy {
  return COPY[lang];
}
