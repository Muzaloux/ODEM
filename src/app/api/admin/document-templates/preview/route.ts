import { z } from "zod";
import { apiError, requireApiPermission } from "@/lib/api-security";
import { pdfResponse } from "@/features/documents/archive";
import { parseDocumentSettings, savedDocumentSettings } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";
import { specimen } from "@/features/documents/specimen";

const input = z.object({ settings: savedDocumentSettings, type: z.string().max(30) });
export async function POST(request: Request) {
  try {
    await requireApiPermission("company.manage");
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Check the preview fields." }, { status: 400 });
    const settings = parseDocumentSettings(parsed.data.settings);
    return pdfResponse(await renderCorporatePdf(specimen(parsed.data.type, settings.language, settings), settings, settings.language), "specimen");
  } catch (error) { return apiError(error); }
}
