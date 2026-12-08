import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPermissions } from "@/lib/permissions";
import { DocumentTemplateEditor } from "@/components/document-template-editor";
import { documentSettingsKey, parseDocumentSettings } from "@/features/documents/config";
import { exportPermissions } from "@/features/documents/exports";
import { CompanyEditor } from "@/components/company-editor";

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) return null;
  const allowed = await getPermissions(session.user.id);
  if (!allowed.has("settings.view")) return null;
  const fr = locale === "fr";
  const canEdit = allowed.has("company.manage");
  const [profile, template] = await Promise.all([
    canEdit ? prisma.companyProfile.findFirst({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }) : null,
    canEdit ? prisma.systemSetting.findUnique({ where: { key: documentSettingsKey } }) : null,
  ]);
  const labels = {
    purchases: fr ? "Bons de commande" : "Purchase orders", inventory: fr ? "État des stocks" : "Inventory balances",
    sales: fr ? "Factures de vente" : "Sales invoices", finance: fr ? "Opérations financières" : "Financial transactions",
    expenses: fr ? "Dépenses" : "Expenses", catalogue: fr ? "Catalogue" : "Catalogue", wholesale: fr ? "Tarifs de gros" : "Wholesale price list",
  };
  const exports = Object.entries(labels).filter(([kind]) => allowed.has(exportPermissions[kind]));
  return <>
    <h1>{fr ? "Profil de l’entreprise et paramètres" : "Company profile and settings"}</h1>
    {canEdit ? <>
      <CompanyEditor profile={profile ? {
        registeredName: profile.registeredName, tradingName: profile.tradingName, address: profile.address, telephone: profile.telephone,
        email: profile.email, websiteUrl: profile.websiteUrl ?? "", niu: profile.niu ?? "", rccm: profile.rccm ?? "",
        legalStructure: profile.legalStructure ?? "", generalManager: profile.generalManager, businessDescription: profile.businessDescription,
      } : null} />
      <DocumentTemplateEditor initial={parseDocumentSettings(template?.value)} locale={locale} />
    </> : <p>{fr ? "Accès en lecture seule." : "You have view access only."}</p>}
    {!!exports.length && <section className="panel">
      <h2>{fr ? "Exports PDF" : "PDF exports"}</h2>
      <div className="employee-actions">{exports.map(([kind, label]) => <a className="button" key={kind} href={`/api/admin/document-exports/${kind}?lang=${locale}`}>{label}</a>)}</div>
      {allowed.has("purchases.view") && <form className="employee-filter" action="/api/admin/document-exports/purchases" method="get">
        <input type="hidden" name="lang" value={locale} />
        <label>{fr ? "Référence du bon de commande" : "Purchase order reference"}<input name="ref" required maxLength={100} /></label>
        <button className="button">{fr ? "Télécharger une copie du bon" : "Download purchase order copy"}</button>
      </form>}
    </section>}
  </>;
}
