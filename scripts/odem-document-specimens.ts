import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseDocumentSettings, type DocumentLanguage } from "../src/features/documents/config";
import { renderCorporatePdf } from "../src/features/documents/render";
import { specimen } from "../src/features/documents/specimen";

const directory = resolve(process.argv[2] ?? "test-results/document-specimens");
const settings = parseDocumentSettings(undefined);
await mkdir(directory, { recursive: true });
for (const language of ["fr", "en"] as DocumentLanguage[]) {
  for (const kind of ["invoice", "proforma", "quote", "delivery", "receipt", "purchase", "statement", "letter"]) {
    const pdf = await renderCorporatePdf(specimen(kind, language, settings), settings, language);
    await writeFile(resolve(directory, `${kind}-${language}.pdf`), pdf);
  }
  const pdf = await renderCorporatePdf(specimen("invoice", language, settings, 95), settings, language);
  await writeFile(resolve(directory, `invoice-multipage-${language}.pdf`), pdf);
}
