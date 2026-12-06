import { apiError,requireApiPermission } from "@/lib/api-security";import { prisma } from "@/lib/prisma";
export async function GET(){try{await requireApiPermission("expenses.view");return Response.json(await prisma.expenseCategory.findMany({where:{active:true},orderBy:{displayOrder:"asc"}}));}catch(e){return apiError(e);}}
