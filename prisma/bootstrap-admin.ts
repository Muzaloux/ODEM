import "dotenv/config";
import { hash } from "argon2";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../src/lib/env";
const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:env.DATABASE_URL})});
async function main(){
  const email=env.ADMIN_EMAIL?.trim().toLowerCase();const password=env.ADMIN_INITIAL_PASSWORD;
  if(!email||!password)throw new Error("ADMIN_EMAIL and ADMIN_INITIAL_PASSWORD must be set.");
  if(password.length<14)throw new Error("ADMIN_INITIAL_PASSWORD must contain at least 14 characters.");
  const existing=await prisma.user.findUnique({where:{email}});
  if(existing){console.log("Administrator already exists; credentials were left unchanged.");return;}
  const role=await prisma.role.findUnique({where:{name:"Super Administrator"}});
  if(!role)throw new Error("Run npm run db:seed before bootstrapping the administrator.");
  const user=await prisma.user.create({data:{firstName:"System",lastName:"Administrator",email,passwordHash:await hash(password),mustChangePassword:true,roles:{create:{roleId:role.id}}}});
  await prisma.auditLog.create({data:{userId:user.id,action:"user.bootstrap",entity:"User",entityId:user.id}});
  console.log("Initial administrator created. Sign in and change the password.");
}
main().catch((e)=>{console.error(e instanceof Error?e.message:"Administrator bootstrap failed.");process.exitCode=1;}).finally(()=>prisma.$disconnect());
