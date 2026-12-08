import { z } from "zod";

export const documentSettingsKey = "documents.corporate-template";
export const layoutVersion = "corporate-a4-v1";
export const documentPalette = { primary: "#123661", secondary: "#1A4A7A", gold: "#82AED8", ink: "#142336", muted: "#627184", line: "#DCE6F1", paper: "#FFFFFF" };

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const documentSettingsInput = z.object({
  language: z.enum(["fr", "en"]).default("fr"),
  primary: color.default(documentPalette.primary),
  secondary: color.default(documentPalette.secondary),
  paymentEn: z.string().trim().max(1400).default(""),
  paymentFr: z.string().trim().max(1400).default(""),
  footer: z.string().trim().max(180).default(""),
  includeSignature: z.boolean().default(false),
  signatory: z.string().trim().max(160).default(""),
});
export const savedDocumentSettings = documentSettingsInput.extend({ revision: z.number().int().positive().default(1) });
export type DocumentSettings = z.infer<typeof savedDocumentSettings>;
export type DocumentLanguage = DocumentSettings["language"];
export function parseDocumentSettings(value: unknown): DocumentSettings {
  return savedDocumentSettings.safeParse(value).data ?? savedDocumentSettings.parse({});
}
