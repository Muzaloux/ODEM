import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { WebsiteContentEditor } from "@/components/website-content-editor";
export default async function WebsiteAdmin({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; const session = await auth(); if (!session?.user) redirect(`/${locale}/login`); if (!(await hasPermission(session.user.id, "website.manage"))) redirect(`/${locale}/admin`); const fr = locale === "fr"; return <><p className="muted">{fr ? "Site public / Contenu" : "Public website / Content"}</p><h1>{fr ? "Contenu du site" : "Website content"}</h1><p className="muted">{fr ? "Modifiez les pages publiques en français et en anglais. Les coordonnées proviennent du profil de l’entreprise." : "Edit public pages in English and French. Contact details come from the company profile."}</p><WebsiteContentEditor locale={locale}/></>; }
