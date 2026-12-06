import { randomBytes } from "node:crypto";
import { hash } from "argon2";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { recordAudit } from "@/lib/audit";

const createSchema = z.object({ firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()), telephone: z.string().trim().max(40).optional(), jobTitle: z.string().trim().max(100).optional(), roleIds: z.array(z.string()).min(1).max(10) });
export async function GET(request: Request) {
  try {
    const session=await auth();if(!session?.user)return NextResponse.json({error:"Unauthorized"},{status:401});await requirePermission(session.user.id,"users.view");
    const url=new URL(request.url);const page=Math.max(1,Number(url.searchParams.get("page")||1));const query=url.searchParams.get("q")?.trim().slice(0,100);
    const where=query?{OR:[{firstName:{contains:query,mode:"insensitive" as const}},{lastName:{contains:query,mode:"insensitive" as const}},{email:{contains:query,mode:"insensitive" as const}}]}:{};
    const [total,items]=await Promise.all([prisma.user.count({where}),prisma.user.findMany({where,orderBy:{createdAt:"desc"},skip:(page-1)*25,take:25,select:{id:true,firstName:true,lastName:true,email:true,telephone:true,jobTitle:true,active:true,lastLoginAt:true,createdAt:true,roles:{select:{role:{select:{id:true,name:true}}}}}})]);
    return NextResponse.json({items,total,page,pageSize:25});
  }catch(error){return NextResponse.json({error:error instanceof Error&&error.message==="FORBIDDEN"?"Forbidden":"Request failed"},{status:error instanceof Error&&error.message==="FORBIDDEN"?403:500});}
}
export async function POST(request:Request){
  try{
    const session=await auth();if(!session?.user)return NextResponse.json({error:"Unauthorized"},{status:401});await requirePermission(session.user.id,"users.create");await requirePermission(session.user.id,"roles.manage");
    const parsed=createSchema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Invalid employee details",issues:parsed.error.flatten()},{status:400});
    const {roleIds,...details}=parsed.data;const roleRows=await prisma.role.findMany({where:{id:{in:roleIds}}});if(roleRows.length!==new Set(roleIds).size)return NextResponse.json({error:"Invalid role"},{status:400});
    if(roleRows.some(r=>r.name==="Super Administrator")&&!await (async()=>{try{await requirePermission(session.user.id,"roles.manage");return true}catch{return false}})())return NextResponse.json({error:"Forbidden"},{status:403});
    const temporaryPassword=randomBytes(24).toString("base64url");
    const user=await prisma.user.create({data:{...details,passwordHash:await hash(temporaryPassword),mustChangePassword:true,roles:{create:roleIds.map(roleId=>({roleId}))}},select:{id:true,firstName:true,lastName:true,email:true,active:true,createdAt:true}});
    await recordAudit({userId:session.user.id,action:"user.created",entity:"User",entityId:user.id});
    return NextResponse.json({user,temporaryPassword},{status:201});
  }catch(error){if(error instanceof Error&&"code" in error&&error.code==="P2002")return NextResponse.json({error:"Email already exists"},{status:409});return NextResponse.json({error:error instanceof Error&&error.message==="FORBIDDEN"?"Forbidden":"Request failed"},{status:error instanceof Error&&error.message==="FORBIDDEN"?403:500});}
}
