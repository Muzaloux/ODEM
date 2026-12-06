import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { requirePermission } from "@/lib/permissions";
import { InventoryError, publicError } from "@/features/inventory/errors";
import { postInventoryOperation } from "@/features/inventory/inventory.service";

const schema = z.object({ mode: z.enum(["receive", "dispatch"]), warehouseId: z.string().min(1), idempotencyKey: z.string().min(8).max(200), reason: z.string().trim().min(3).max(1000), reference: z.string().max(120).optional(), lines: z.array(z.object({ variantId: z.string().min(1), quantity: z.union([z.string(), z.number()]).transform(String), packagingId: z.string().optional(), batchId: z.string().optional(), batchNumber: z.string().max(120).optional(), manufactureDate: z.coerce.date().optional(), expiryDate: z.coerce.date().optional(), purchaseCost: z.union([z.string(), z.number()]).transform(String).optional() })).min(1).max(100) });

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = schema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ error: "Invalid inventory operation", issues: body.error.flatten() }, { status: 400 });
    await requirePermission(session.user.id, body.data.mode === "receive" ? "inventory.receive" : "inventory.dispatch");
    const result = await postInventoryOperation({ key: body.data.idempotencyKey, ...body.data, userId: session.user.id });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (error instanceof InventoryError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    const normalized = publicError(error);
    return NextResponse.json({ error: normalized.error, code: normalized.code }, { status: normalized.status });
  }
}
