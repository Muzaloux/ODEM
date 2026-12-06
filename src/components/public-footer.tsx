import { prisma } from "@/lib/prisma";
import { BrandLockup } from "@/components/brand-lockup";
export async function PublicFooter({ locale = "en" }: { locale?: string }) {
 const fr = locale === "fr";
 const company = await prisma.companyProfile.findFirst({ orderBy: { createdAt: "asc" } }).catch(() => null);
 return <footer className="footer"><div className="container footer-inner">
  <div className="footer-brand"><BrandLockup href={`/${locale}`} subtitle={fr?"Commerce & distribution":"Trade & distribution"}/><p>{company?.address || (fr?"Bekoko, Bonaberi, Douala, Cameroun":"Bekoko, Bonaberi, Douala, Cameroon")}</p></div>
  <div className="footer-contact"><span className="footer-label">{fr?"Contact":"Contact"}</span><a href={`tel:${company?.telephone || "+237677813000"}`}>{company?.telephone || "+237 677 813 000"}</a><a href={`mailto:${company?.email || "foncha21@yahoo.com"}`}>{company?.email || "foncha21@yahoo.com"}</a></div>
  <div className="footer-bottom"><small>© {new Date().getFullYear()} {company?.tradingName || "ETS ODEM"}</small><small>{fr?"Douala, Cameroun":"Douala, Cameroon"}</small></div>
 </div></footer>;
}
