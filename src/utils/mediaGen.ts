export interface GeneratedImageItem {
  id: string;
  prompt: string;
  seed: number;
  url: string;
}

export const IMAGE_GEN_PROTOCOL = `[توليد الصور]
عند طلب توليد صورة أو رسم شيء، أخرج سطراً أخيراً:
[[IMAGE: English detailed creative prompt, 20-60 words]]
ثم جملة عربية قصيرة تصف ما تم طلبه.`;

export const PLANNING_MODE_PROTOCOL = `[وضع التخطيط]
عند أي طلب تخطيطي: اسأل سؤالاً توضيحياً واحداً إن لزم، ثم أجب بـ: الهدف | المدة | المراحل (3-6 بعنوان+مهام+مدة+معيار نجاح) | المخاطر | الموارد | الخطوة التالية فوراً. كن محدداً وواثقاً.`;

const IMAGE_TAG_SOURCE = "\\[\\[IMAGE:\\s*([^\\]]+)\\]\\]";

export function createImageTagRegex(): RegExp {
  return new RegExp(IMAGE_TAG_SOURCE, "g");
}

export function hashPromptSeed(prompt: string): number {
  let hash = 2166136261;
  for (let i = 0; i < prompt.length; i++) {
    hash ^= prompt.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 999999;
}

export function buildPollinationsUrl(prompt: string, seed: number): string {
  const cleanPrompt = prompt.trim();
  const safeSeed = Number.isFinite(seed) ? Math.abs(Math.round(seed)) : 42;
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&nologo=true&seed=${safeSeed}`;
}

export function parseGeneratedImages(text: string): {
  images: GeneratedImageItem[];
  cleanedText: string;
} {
  if (!text || !text.includes("[[IMAGE:")) {
    return { images: [], cleanedText: text };
  }

  const images: GeneratedImageItem[] = [];
  const cleanedText = text
    .replace(createImageTagRegex(), (_raw, promptRaw: string) => {
      const prompt = promptRaw.trim();
      if (prompt.length > 0) {
        const seed = hashPromptSeed(`${prompt}#${images.length}`);
        images.push({
          id: `img-${seed}-${images.length}`,
          prompt,
          seed,
          url: buildPollinationsUrl(prompt, seed),
        });
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { images, cleanedText };
}

export function stripImageTagsForDisplay(text: string): string {
  if (!text || !text.includes("[[IMAGE:")) return text;
  let out = text.replace(createImageTagRegex(), "");
  const incompleteIdx = out.lastIndexOf("[[IMAGE:");
  if (incompleteIdx !== -1 && out.indexOf("]]", incompleteIdx) === -1) {
    out = out.slice(0, incompleteIdx);
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
