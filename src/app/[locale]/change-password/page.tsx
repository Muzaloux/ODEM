import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/components/password-change-form";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Change password", robots: { index: false, follow: false } };
export default async function ChangePassword({params}:{params:Promise<{locale:string}>}){const [{locale},session]=await Promise.all([params,auth()]);if(!session?.user)redirect(`/${locale}/login`);return <PasswordChangeForm/>;}
