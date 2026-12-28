export type Lang = "ar" | "en";

export const LOGICART_GATEWAY_ERROR_AR =
  "تعذّر إتمام الطلب. البيانات سليمة، والمشكلة من جهتنا — جرّب مرة أخرى بعد دقيقة.";

export type UiCopy = {
  brandName: string;
  tagline: string;
  welcomeGreeting: string;
  unknownAppNotice: (requestedApp: string) => string;
  mergedAppNotice: (requestedApp: string, targetName: string) => string;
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
  stopGeneration: string;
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
  attachFile: string;
  dropFilesHint: string;
  removeAttachment: string;
  attachmentsTooLarge: string;
  speakMessage: string;
  stopSpeaking: string;
  downloadCode: string;
  runCode: string;
  closePreview: string;
  rerunCode: string;
  diagnoseProblem: string;
  settingsLabel: string;
  settingsGeneral: string;
  settingsMemory: string;
  settingsAppearance: string;
  settingsAbout: string;
  userNameLabel: string;
  userNamePlaceholder: string;
  dialectLabel: string;
  dialectMsr: string;
  dialectFusha: string;
  dialectEn: string;
  autoSpeakLabel: string;
  codeModeLabel: string;
  memoryBackupExport: string;
  memoryImport: string;
  memoryClearAll: string;
  memoryClearConfirm: string;
  memoryEmpty: string;
  memoryLearnedToast: string;
  dialectDetectedHint: string;
  savePreference: string;
};

const COPY: Record<Lang, UiCopy> = {
  ar: {
    brandName: "رفيق Rafeeq",
    tagline: "LogicArt — هندسة الفن.. وإبداع التكنولوجيا",
    welcomeGreeting: "أهلاً بك مع رفيق",
    unknownAppNotice: (requestedApp) =>
      `التطبيق «${requestedApp}» غير مسجّل، تم التحويل إلى المساعد الافتراضي.`,
    mergedAppNotice: (requestedApp, targetName) =>
      `تم دمج «${requestedApp}» في تطبيق «${targetName}».`,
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
    stopGeneration: "إيقاف التوليد",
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
    attachFile: "إرفاق ملف",
    dropFilesHint: "أفلت الملفات هنا",
    removeAttachment: "إزالة المرفق",
    attachmentsTooLarge: "المرفقات أكبر من 4MB",
    speakMessage: "قراءة بصوت عالٍ",
    stopSpeaking: "إيقاف القراءة",
    downloadCode: "تحميل",
    runCode: "▶ تشغيل",
    closePreview: "إغلاق المعاينة",
    rerunCode: "إعادة التشغيل",
    diagnoseProblem: "شخّص المشكلة",
    settingsLabel: "الإعدادات",
    settingsGeneral: "عام",
    settingsMemory: "الذاكرة",
    settingsAppearance: "المظهر",
    settingsAbout: "عن التطبيق",
    userNameLabel: "اسم المستخدم",
    userNamePlaceholder: "مثال: أحمد",
    dialectLabel: "اللهجة",
    dialectMsr: "مصري",
    dialectFusha: "فصحى",
    dialectEn: "English",
    autoSpeakLabel: "القراءة الصوتية التلقائية للردود",
    codeModeLabel: "وضع الكود (كود كامل بلا شرح طويل)",
    memoryBackupExport: "نسخ احتياطي (JSON)",
    memoryImport: "استيراد",
    memoryClearAll: "نسيان الكل",
    memoryClearConfirm: "هل تريد حذف كل ذاكرة رفيق نهائياً؟",
    memoryEmpty: "لا توجد عناصر محفوظة في الذاكرة بعد.",
    memoryLearnedToast: "تم التعلم من التصحيح",
    dialectDetectedHint: "تم التبديل للمصري في هذا الرد. هل تريد حفظها كلهجتك الافتراضية؟",
    savePreference: "حفظ التفضيل",
  },
  en: {
    brandName: "رفيق Rafeeq",
    tagline: "LogicArt — Engineering Art & Tech Innovation",
    welcomeGreeting: "Welcome to Rafeeq",
    unknownAppNotice: (requestedApp) =>
      `Unknown app "${requestedApp}". Switched to the default assistant.`,
    mergedAppNotice: (requestedApp, targetName) =>
      `"${requestedApp}" has been merged into "${targetName}".`,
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
    stopGeneration: "Stop generating",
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
    attachFile: "Attach file",
    dropFilesHint: "Drop files here",
    removeAttachment: "Remove attachment",
    attachmentsTooLarge: "Attachments exceed 4MB",
    speakMessage: "Read aloud",
    stopSpeaking: "Stop reading",
    downloadCode: "Download",
    runCode: "▶ Run",
    closePreview: "Close preview",
    rerunCode: "Rerun",
    diagnoseProblem: "Diagnose issue",
    settingsLabel: "Settings",
    settingsGeneral: "General",
    settingsMemory: "Memory",
    settingsAppearance: "Appearance",
    settingsAbout: "About",
    userNameLabel: "Your name",
    userNamePlaceholder: "e.g. Ahmed",
    dialectLabel: "Dialect",
    dialectMsr: "Egyptian",
    dialectFusha: "Fusha",
    dialectEn: "English",
    autoSpeakLabel: "Auto-speak assistant replies",
    codeModeLabel: "Code mode (complete code, brief text)",
    memoryBackupExport: "Backup (JSON)",
    memoryImport: "Import",
    memoryClearAll: "Forget all",
    memoryClearConfirm: "Delete all stored Rafeeq memory permanently?",
    memoryEmpty: "No saved memory items yet.",
    memoryLearnedToast: "Learned from correction",
    dialectDetectedHint: "Switched to Egyptian Arabic for this reply. Save as default?",
    savePreference: "Save preference",
  },
};

export function getCopy(lang: Lang): UiCopy {
  return COPY[lang];
}
