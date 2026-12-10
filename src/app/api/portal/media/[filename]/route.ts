import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { requirePortalAccount } from "@/lib/customer-portal";
import { createAdminClient } from "@/lib/supabase/admin";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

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
    if (image.product.status !== "ACTIVE" || image.product.publication !== "PUBLISHED" || !image.product.category.active || image.reuseStatus !== "PERMITTED") return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  } else if (session.user.accountType !== "employee" || !(await hasPermission(session.user.id, "products.view"))) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  let bytes: ArrayBuffer | null = null;
  let contentType = image.mimeType;
  // Keep source originals intact and serve a local WebP derivative when one exists.
  if (!filename.toLowerCase().endsWith(".webp")) {
    try {
      const derivative = await readFile(join(process.cwd(), "private", "catalogue", filename.replace(/\.(?:jpe?g|png)$/i, ".webp")));
      bytes = derivative.buffer.slice(derivative.byteOffset, derivative.byteOffset + derivative.byteLength) as ArrayBuffer;
      contentType = "image/webp";
    } catch { /* Existing remote images may not have a local derivative. */ }
  }
  if (!bytes && !filename.toLowerCase().endsWith(".webp")) {
    try {
      const derivativeName = filename.replace(/\.(?:jpe?g|png)$/i, ".webp");
      const { data } = await createAdminClient().storage.from("catalogue").download(derivativeName);
      if (data) {
        bytes = await data.arrayBuffer();
        contentType = "image/webp";
      }
    } catch { /* Fall back to the stored source original below. */ }
  }
  if (!bytes) {
    try {
      const { data } = await createAdminClient().storage.from("catalogue").download(filename);
      if (!data) throw new Error("Image not found in storage");
      bytes = await data.arrayBuffer();
    } catch {
      // Catalogue seed images ship in the traced private asset directory; uploads live in Supabase Storage.
      try {
        const local = await readFile(join(process.cwd(), "private", "catalogue", filename));
        bytes = local.buffer.slice(local.byteOffset, local.byteOffset + local.byteLength) as ArrayBuffer;
      } catch {
        return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
      }
    }
  }
  return new Response(bytes, { headers: { "Content-Type": contentType, "Content-Length": String(bytes.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
}
