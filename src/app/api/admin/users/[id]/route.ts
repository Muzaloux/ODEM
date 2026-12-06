import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { hash } from "argon2";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
const schema=z.object({firstName:z.string().trim().min(1).max(80).optional(),lastName:z.string().trim().min(1).max(80).optional(),telephone:z.string().trim().max(40).nullable().optional(),jobTitle:z.string().trim().max(100).nullable().optional(),active:z.boolean().optional(),resetPassword:z.boolean().optional(),roleIds:z.array(z.string()).min(1).max(10).optional()});
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const session=await auth();if(!session?.user)return NextResponse.json({error:"Unauthorized"},{status:401});const {id}=await params;const parsed=schema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Invalid employee details"},{status:400});const data=parsed.data;
  const before=await prisma.user.findUnique({where:{id},include:{roles:{include:{role:true}}}});if(!before)return NextResponse.json({error:"Not found"},{status:404});
  if(before.roles.some(r=>r.role.name==="Super Administrator"))await requirePermission(session.user.id,"roles.manage");
  await requirePermission(session.user.id,data.roleIds?"roles.manage":data.active===false?"users.deactivate":"users.update");
  const previouslySuper=before.roles.some(r=>r.role.name==="Super Administrator");const remainsSuper=data.roleIds?((await prisma.role.findMany({where:{id:{in:data.roleIds},name:"Super Administrator"}})).length>0):previouslySuper;
  const temporaryPassword=data.resetPassword?randomBytes(24).toString("base64url"):undefined;
  const resetPasswordHash=temporaryPassword?await hash(temporaryPassword):undefined;
  const updated=await prisma.$transaction(async tx=>{
    if(previouslySuper&&before.active&&(data.active===false||data.roleIds&&!remainsSuper)){
      const activeAdmins=await tx.user.count({where:{active:true,roles:{some:{role:{name:"Super Administrator"}}}}});
      if(activeAdmins<=1)throw new Error("LAST_SUPER_ADMIN");
    }
    const user=await tx.user.update({where:{id},data:{firstName:data.firstName,lastName:data.lastName,telephone:data.telephone,jobTitle:data.jobTitle,active:data.active,...(temporaryPassword?{passwordHash:resetPasswordHash,mustChangePassword:true,sessionVersion:{increment:1}}:{}),...(data.active===false?{sessionVersion:{increment:1}}:{})}});
    if(data.roleIds){await tx.userRole.deleteMany({where:{userId:id}});await tx.userRole.createMany({data:data.roleIds.map(roleId=>({userId:id,roleId}))});}
    await tx.auditLog.create({data:{userId:session.user.id,action:data.resetPassword?"user.password_reset":data.active===false?"user.deactivated":data.active===true?"user.activated":data.roleIds?"user.roles_changed":"user.updated",entity:"User",entityId:id,metadata:{changedFields:Object.keys(data).join(",")}}});return {user,temporaryPassword};
  },{isolationLevel:"Serializable"});
  return NextResponse.json({id:updated.user.id,firstName:updated.user.firstName,lastName:updated.user.lastName,email:updated.user.email,active:updated.user.active,...(updated.temporaryPassword?{temporaryPassword:updated.temporaryPassword}:{})});
 }catch(error){const denied=error instanceof Error&&error.message==="FORBIDDEN";const lastAdmin=error instanceof Error&&error.message==="LAST_SUPER_ADMIN";return NextResponse.json({error:denied?"Forbidden":lastAdmin?"Cannot deactivate or remove the last active Super Administrator":"Request failed"},{status:denied?403:lastAdmin?409:500});}
}
