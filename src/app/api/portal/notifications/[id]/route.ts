import { requirePortalAccount, customerApiError } from "@/lib/customer-portal";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePortalAccount();
    const { id } = await params;
    await prisma.notification.updateMany({ where: { id, userId: session.user.id, readAt: null }, data: { readAt: new Date() } });
    const locale = new URL(request.url).searchParams.get("locale") === "fr" ? "fr" : "en";
    return Response.redirect(new URL(`/${locale}/portal/notifications`, request.url), 303);
  } catch (error) { return customerApiError(error); }
}
