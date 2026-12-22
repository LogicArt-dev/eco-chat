import type { Dialect } from "./settings";

export function cleanTextForSpeech(markdown: string): string {
  return markdown
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // Remove inline code
    .replace(/`([^`]*)`/g, "$1")
    // Convert markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1")
    // Remove bare URLs
    .replace(/https?:\/\/\S+/gi, " ")
    // Remove markdown headings / blockquotes / list bullets
    .replace(/^\s{0,3}(#{1,6}|>|[-*•]|\d+[.)])\s+/gm, "")
    // Remove emphasis markers
    .replace(/[*_~]+/g, "")
    // Remove decorative symbols that sound awkward
    .replace(/[🩺📄🎬🔊]/g, " ")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function pickSpeechVoice(
  voices: readonly SpeechSynthesisVoice[],
  dialect: Dialect
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const preferences =
    dialect === "en"
      ? ["en-us", "en-gb", "en"]
      : dialect === "ar-fusha"
        ? ["ar-sa", "ar-eg", "ar"]
        : ["ar-eg", "ar-sa", "ar"];

  for (const pref of preferences) {
    const exact = voices.find((v) => v.lang.toLowerCase() === pref);
    if (exact) return exact;
    const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(pref));
    if (prefix) return prefix;
  }
  return null;
}

export function supportsSpeechSynthesis(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function stopSpeaking(): void {
  if (!supportsSpeechSynthesis()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore errors in sandboxed iframes
  }
}

export function speakText(
  rawText: string,
  dialect: Dialect,
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (!supportsSpeechSynthesis()) return false;
  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = dialect === "en" ? "en-US" : dialect === "ar-fusha" ? "ar-SA" : "ar-EG";
    const voice = pickSpeechVoice(window.speechSynthesis.getVoices(), dialect);
    if (voice) utterance.voice = voice;
    utterance.rate = dialect === "en" ? 1 : 0.98;
    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onError?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    callbacks?.onError?.();
    return false;
  }
}
