import { convertLead } from "@/features/crm/crm.service";
import { apiError,jsonBodyError,requireApiPermission } from "@/lib/api-security";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){let user:string;try{user=await requireApiPermission("leads.convert");}catch(e){return apiError(e);}let body:unknown;try{body=await request.json();}catch{return jsonBodyError();}const parsed=z.object({categoryId:z.string().optional()}).safeParse(body);if(!parsed.success)return Response.json({error:"Invalid conversion request."},{status:400});const {id}=await params;try{const all=await hasPermission(user,"leads.viewAll");const lead=await prisma.lead.findFirst({where:{id,...(all?{}:{assignedToId:user})}});if(!lead)return Response.json({error:"Prospect not found."},{status:404});const value=await convertLead(user,id,parsed.data.categoryId);return Response.json(value,{status:201});}catch(e){return apiError(e);}}
