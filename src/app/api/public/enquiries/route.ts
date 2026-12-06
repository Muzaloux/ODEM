import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { nextBusinessReference } from "@/features/crm/crm.service";
import { canonicalHash } from "@/features/inventory/math";

const schema = z.object({
  name: z.string().trim().min(2).max(180), organization: z.string().trim().max(180).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  telephone: z.string().trim().min(5).max(40).optional().or(z.literal("")),
  locale: z.enum(["en", "fr"]).default("en"), message: z.string().trim().min(5).max(3000),
  requestedItems: z.array(z.object({ productId: z.string().optional(), productName: z.string().trim().max(180), variantId: z.string().optional(), packagingId: z.string().optional(), quantity: z.string().trim().max(30).optional(), unit: z.string().trim().max(60).optional() })).max(50).default([]),
}).refine((v) => !!v.email || !!v.telephone, { message: "Provide an email address or telephone number." });

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await request.json(); } catch { return Response.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "Please check the enquiry details.", issues: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  const fingerprint = createHash("sha256").update(canonicalHash({ email: data.email?.toLowerCase() ?? "", telephone: data.telephone?.replace(/\D/g, "") ?? "", message: data.message.toLowerCase().replace(/\s+/g, " "), requestedItems: data.requestedItems })).digest("hex");
  try {
    const recent = await prisma.businessEnquiry.findFirst({ where: { fingerprint, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } }, select: { reference: true } });
    if (recent) return Response.json({ reference: recent.reference, duplicate: true }, { status: 200 });
    const enquiry = await prisma.$transaction(async (tx) => {
      const reference = await nextBusinessReference(tx, "enquiry", "ENQ");
      return tx.businessEnquiry.create({ data: { ...data, email: data.email || null, telephone: data.telephone || null, organization: data.organization || null, reference, fingerprint, requestedItems: data.requestedItems } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ reference: enquiry.reference }, { status: 201 });
  } catch { return Response.json({ error: "The enquiry could not be saved. Please try again." }, { status: 503 }); }
}
