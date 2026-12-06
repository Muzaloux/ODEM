import { customerSchema } from "@/features/crm/validation";
import { createCustomer } from "@/features/crm/crm.service";
import { apiError, jsonBodyError, requireApiPermission } from "@/lib/api-security";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = await requireApiPermission("customers.view");
    const [all, params] = await Promise.all([hasPermission(userId,"customers.viewAll"), Promise.resolve(new URL(request.url).searchParams)]);
    const page = Math.max(1, Number(params.get("page")) || 1); const pageSize = Math.min(100, Math.max(1, Number(params.get("pageSize")) || 25)); const q=params.get("q")?.trim().slice(0,100);
    const where = { ...(all ? {} : { assignedToId: userId }), ...(params.get("status") ? {status: params.get("status") as "DRAFT"|"PROSPECT"|"ACTIVE"|"INACTIVE"|"SUSPENDED"|"ARCHIVED"} : {}), ...(params.get("categoryId") ? {categoryId:params.get("categoryId")!} : {}), ...(q ? { OR: [{registeredName:{contains:q,mode:"insensitive" as const}},{tradingName:{contains:q,mode:"insensitive" as const}},{reference:{contains:q,mode:"insensitive" as const}},{telephone:{contains:q}}] } : {}) };
    const [total,items]=await Promise.all([prisma.customer.count({where}),prisma.customer.findMany({where,skip:(page-1)*pageSize,take:pageSize,orderBy:{updatedAt:"desc"},select:{id:true,reference:true,entityType:true,registeredName:true,tradingName:true,status:true,telephone:true,email:true,city:true,updatedAt:true,category:{select:{nameEn:true,nameFr:true}},assignedTo:{select:{id:true,firstName:true,lastName:true}}}})]);
    return Response.json({items,total,page,pageSize});
  } catch(error){return apiError(error);}
}
export async function POST(request: Request){
  let userId:string;try{userId=await requireApiPermission("customers.create");}catch(error){return apiError(error);}
  let raw:unknown;try{raw=await request.json();}catch{return jsonBodyError();}
  const parsed=customerSchema.safeParse(raw);if(!parsed.success)return Response.json({error:"Invalid customer information.",issues:parsed.error.flatten()},{status:400});
  try {
    if(parsed.data.assignedToId && parsed.data.assignedToId!==userId && !(await hasPermission(userId,"customers.assign")))return Response.json({error:"You cannot assign this customer to another employee.",code:"FORBIDDEN"},{status:403});
    return Response.json(await createCustomer(userId,{...parsed.data,assignedToId:parsed.data.assignedToId??userId}),{status:201});
  }catch(error){return apiError(error);}
}
