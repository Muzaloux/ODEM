import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requirePortalAccount } from "@/lib/customer-portal";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;
  if (!/^[a-z0-9-]+\.(?:jpe?g|png|webp)$/i.test(filename)) return new Response(null, { status: 404 });
  const session = await auth();
  if (!session?.user) return new Response(null, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const image = await prisma.productImage.findUnique({ where: { storageKey: `/catalogue/${filename}` }, include: { product: { select: { status: true, publication: true, category: { select: { active: true } } } } } });
  if (!image) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (session.user.accountType === "customer") {
    try { await requirePortalAccount({ approved: true }); } catch { return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } }); }
    if (image.product.status !== "ACTIVE" || image.product.publication !== "PUBLISHED" || !image.product.category.active) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  } else if (session.user.accountType !== "employee" || !(await hasPermission(session.user.id, "products.view"))) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const { data, error } = await createAdminClient().storage.from("catalogue").download(filename);
  if (error || !data) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const bytes = await data.arrayBuffer();
  return new Response(bytes, { headers: { "Content-Type": image.mimeType, "Content-Length": String(bytes.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
