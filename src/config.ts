export const GATEWAY_URL = "https://eco-gateway.logicart.workers.dev";
export const MAX_STORED_MESSAGES = 50;
export const MAX_CONTEXT_MESSAGES = 20;
export const CHATS_INDEX_KEY = "logicart_chats_index";
export const CHAT_SESSION_PREFIX = "logicart_chat_";
export const MODE_STORAGE_KEY = "logicart_mode";
export const SETTINGS_STORAGE_KEY = "logicart_rafeeq_settings_v2";
export const MEMORY_FALLBACK_KEY = "logicart_rafeeq_memory_v2";
export const MAX_TOTAL_ATTACHMENTS_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_BASE64_BYTES = 1.5 * 1024 * 1024;
export const IMAGE_RECOMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
export const REQUEST_TIMEOUT_MS = 30000;
export const APP_VERSION = "2.0.0";

export const FEATURE_FLAGS = {
  imageAnalysis: false,
} as const;
