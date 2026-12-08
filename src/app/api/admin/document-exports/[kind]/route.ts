import { apiError, requireApiPermission } from "@/lib/api-security";
import { buildExport, exportPermissions, renderExport } from "@/features/documents/exports";

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  try {
    const { kind } = await params;
    if (!Object.hasOwn(exportPermissions, kind)) return new Response(null, { status: 404 });
    const user = await requireApiPermission(exportPermissions[kind]);
    const query = new URL(request.url).searchParams;
    const language = query.get("lang") === "fr" ? "fr" : "en";
    const ref = query.get("ref")?.slice(0, 100);
    return await renderExport(await buildExport(kind, language, user, ref), language, user);
  } catch (error) { return apiError(error); }
}
