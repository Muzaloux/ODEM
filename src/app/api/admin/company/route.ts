import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { recordAudit } from "@/lib/audit";
const schema=z.object({registeredName:z.string().trim().min(1).max(160),tradingName:z.string().trim().min(1).max(120),address:z.string().trim().min(1).max(500),telephone:z.string().trim().max(40),email:z.string().email().max(254),websiteUrl:z.union([z.string().url(),z.literal("")]).optional(),niu:z.string().max(80).optional(),rccm:z.string().max(80).optional(),legalStructure:z.string().max(120).optional(),generalManager:z.string().trim().min(1).max(160),businessDescription:z.string().trim().max(2000)});
export async function GET(){const session=await auth();if(!session?.user)return NextResponse.json({error:"Unauthorized"},{status:401});try{await requirePermission(session.user.id,"settings.view");const profile=await prisma.companyProfile.findFirst();return NextResponse.json(profile);}catch{return NextResponse.json({error:"Forbidden"},{status:403});}}
export async function PUT(request:Request){
 const session=await auth();if(!session?.user)return NextResponse.json({error:"Unauthorized"},{status:401});
 try{await requirePermission(session.user.id,"company.manage");const parsed=schema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Invalid company profile",issues:parsed.error.flatten()},{status:400});const data={...parsed.data,websiteUrl:parsed.data.websiteUrl||null};const current=await prisma.companyProfile.findFirst();const profile=current?await prisma.companyProfile.update({where:{id:current.id},data}):await prisma.companyProfile.create({data});await recordAudit({userId:session.user.id,action:"company.updated",entity:"CompanyProfile",entityId:profile.id,metadata:{changedFields:Object.keys(data).join(",")}});return NextResponse.json(profile);}catch(e){const denied=e instanceof Error&&e.message==="FORBIDDEN";return NextResponse.json({error:denied?"Forbidden":"Request failed"},{status:denied?403:500});}
}
