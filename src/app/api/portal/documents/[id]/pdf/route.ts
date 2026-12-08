import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { archiveDocument, pdfResponse } from "@/features/documents/archive";
import { officialDocument, object } from "@/features/documents/commercial";
import { parseDocumentSettings } from "@/features/documents/config";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const user = session?.user;
  if (!user || user.accountType !== "customer" || !user.customerId || user.portalStatus !== "APPROVED" || user.mustChangePassword) {
    return new Response(null, { status: 403 });
  }
  const { id } = await params;
  const doc = await prisma.commercialDocument.findFirst({
    where: { id, customerId: user.customerId, type: { in: ["QUOTATION", "INVOICE", "SALES_ORDER", "DELIVERY_NOTE", "PAYMENT_RECEIPT", "PROFORMA", "CREDIT_NOTE", "CUSTOMER_STATEMENT"] } },
  });
  if (!doc || !officialDocument(doc)) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const requested = query.get("lang");
  const language = requested === "en" || requested === "fr" ? requested : parseDocumentSettings(object(doc.snapshot).documentTemplate).language;
  try {
    const artifact = await archiveDocument(doc, language, user.id);
    return pdfResponse(artifact.pdf, doc.reference, query.has("download"));
  } catch {
    return Response.json({ error: "The PDF is temporarily unavailable." }, { status: 503 });
  }
}
