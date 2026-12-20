export type Lang = "ar" | "en";

export type UiCopy = {
  missingAppTitle: string;
  missingAppHint: string;
  unknownAppNotice: (requestedApp: string) => string;
  clearChat: string;
  switchToLight: string;
  switchToDark: string;
  composerPlaceholder: string;
  composerLabel: string;
  send: string;
  retry: string;
  dismiss: string;
  technicalDetails: string;
  typing: string;
  messageListLabel: string;
  you: string;
  networkError: string;
  timeoutError: string;
  invalidResponseError: string;
  genericError: string;
  footerLatencyUnit: string;
  composerHint: string;
};

const COPY: Record<Lang, UiCopy> = {
  ar: {
    missingAppTitle: "يرجى تحديد التطبيق عبر ?app=",
    missingAppHint: "التطبيقات المتاحة:",
    unknownAppNotice: (requestedApp) =>
      `التطبيق «${requestedApp}» غير معروف، تم التحويل إلى المساعد الافتراضي.`,
    clearChat: "مسح المحادثة",
    switchToLight: "الوضع الفاتح",
    switchToDark: "الوضع الداكن",
    composerPlaceholder: "اكتب رسالتك...",
    composerLabel: "رسالتك",
    send: "إرسال",
    retry: "إعادة المحاولة",
    dismiss: "إغلاق",
    technicalDetails: "التفاصيل التقنية",
    typing: "جاري كتابة الرد...",
    messageListLabel: "المحادثة",
    you: "أنت",
    networkError: "تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.",
    timeoutError: "انتهت مهلة انتظار الرد. حاول مرة أخرى.",
    invalidResponseError: "وصل رد غير صالح من الخادم.",
    genericError: "حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.",
    footerLatencyUnit: "ms",
    composerHint: "Enter للإرسال · Shift+Enter لسطر جديد",
  },
  en: {
    missingAppTitle: "يرجى تحديد التطبيق عبر ?app=",
    missingAppHint: "Available apps:",
    unknownAppNotice: (requestedApp) =>
      `Unknown app "${requestedApp}". Switched to the default assistant.`,
    clearChat: "Clear chat",
    switchToLight: "Light theme",
    switchToDark: "Dark theme",
    composerPlaceholder: "Type a message...",
    composerLabel: "Your message",
    send: "Send",
    retry: "Retry",
    dismiss: "Dismiss",
    technicalDetails: "Technical details",
    typing: "Writing reply...",
    messageListLabel: "Messages",
    you: "You",
    networkError: "Could not reach the gateway. Check your connection and retry.",
    timeoutError: "The request timed out. Please try again.",
    invalidResponseError: "Received an invalid response from the gateway.",
    genericError: "Something went wrong. Please try again.",
    footerLatencyUnit: "ms",
    composerHint: "Enter to send · Shift+Enter for new line",
  },
};

export function getCopy(lang: Lang): UiCopy {
  return COPY[lang];
}
