import { z } from "zod";
import { requirePortalAccount, customerApiError, rejectCrossOriginForm } from "@/lib/customer-portal";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({ preferredLanguage: z.enum(["en", "fr"]) });

export async function POST(request: Request) {
  try {
    const originError = rejectCrossOriginForm(request);
    if (originError) return originError;
    const { account } = await requirePortalAccount();
    const form = await request.formData();
    const parsed = bodySchema.safeParse({ preferredLanguage: form.get("preferredLanguage") });
    if (!parsed.success) return Response.json({ error: "Choose a supported language." }, { status: 400 });
    await prisma.customerPortalAccount.update({ where: { id: account.id }, data: parsed.data });
    return Response.redirect(new URL(`/${parsed.data.preferredLanguage}/portal/settings?saved=1`, request.url), 303);
  } catch (error) { return customerApiError(error); }
}
