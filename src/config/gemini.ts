export const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image';
export const GEMINI_AUDIT_MODEL = 'gemini-3.8-flash';

export const getGeminiApiKey = (): string => import.meta.env.VITE_GEMINI_API_KEY ?? '';
