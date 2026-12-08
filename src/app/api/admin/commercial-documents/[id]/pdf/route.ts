import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { commercialReadPermission } from "@/features/sales/document-display";
import { archiveDocument, pdfResponse } from "@/features/documents/archive";
import { commercialModel, officialDocument, object } from "@/features/documents/commercial";
import { parseDocumentSettings } from "@/features/documents/config";
import { renderCorporatePdf } from "@/features/documents/render";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || session.user.accountType !== "employee" || session.user.mustChangePassword) return new Response(null, { status: 401 });
  const { id } = await params;
  const doc = await prisma.commercialDocument.findUnique({ where: { id } });
  const permission = doc && commercialReadPermission[doc.type];
  if (!doc || !permission || !(await hasPermission(session.user.id, permission))) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const requested = query.get("lang");
  const language = requested === "en" || requested === "fr" ? requested : parseDocumentSettings(object(doc.snapshot).documentTemplate).language;
  try {
    if (doc.status === "DRAFT") {
      const { model, settings } = commercialModel(doc, language);
      return pdfResponse(await renderCorporatePdf(model, settings, language), doc.reference + "-draft", query.has("download"));
    }
    const existing = await prisma.documentArtifact.findUnique({ where: { documentId_language: { documentId: id, language } } });
    if (!officialDocument(doc)) return new Response(null, { status: 404 });
    if (existing) return pdfResponse(existing.pdf, doc.reference, query.has("download"));
    const artifact = await archiveDocument(doc, language, session.user.id);
    return pdfResponse(artifact.pdf, doc.reference, query.has("download"));
  } catch {
    return Response.json({ error: "The PDF could not be prepared. The document is unchanged. Try opening it again." }, { status: 503 });
  }
}
