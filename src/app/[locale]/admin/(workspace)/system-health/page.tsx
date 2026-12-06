import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export default async function SystemHealthPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, session] = await Promise.all([params, auth()]);
  if (!session?.user) redirect(`/${locale}/login`);
  if (!(await hasPermission(session.user.id, "system.health.view"))) redirect(`/${locale}/admin`);
  const [runs, dbCheck] = await Promise.all([
    prisma.automationExecution.findMany({ orderBy: { startedAt: "desc" }, take: 20, select: { jobType: true, status: true, attempts: true, startedAt: true, completedAt: true, errorCode: true } }),
    prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`,
  ]);
  const fr = locale === "fr";
  return <><p className="muted">{fr ? "Administration / Supervision" : "Administration / System health"}</p><h1>{fr ? "Supervision du système" : "System health"}</h1>
    <div className="panel"><strong>{fr ? "Base de données" : "Database"}: </strong>{dbCheck.length ? (fr ? "Disponible" : "Available") : (fr ? "Indisponible" : "Unavailable")}</div>
    <section className="section"><h2>{fr ? "Exécutions planifiées récentes" : "Recent scheduled runs"}</h2><div className="table-wrap"><table><thead><tr><th>{fr ? "Tâche" : "Job"}</th><th>{fr ? "État" : "Status"}</th><th>{fr ? "Tentatives" : "Attempts"}</th><th>{fr ? "Début" : "Started"}</th><th>{fr ? "Erreur" : "Error"}</th></tr></thead><tbody>{runs.map((run) => <tr key={`${run.jobType}-${run.startedAt.toISOString()}`}><td>{run.jobType}</td><td>{run.status}</td><td>{run.attempts}</td><td>{new Intl.DateTimeFormat(fr ? "fr-CM" : "en-CM", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Douala" }).format(run.startedAt)}</td><td>{run.errorCode ?? "—"}</td></tr>)}{runs.length === 0 ? <tr><td colSpan={5} className="muted">{fr ? "Aucune exécution enregistrée." : "No scheduled runs recorded."}</td></tr> : null}</tbody></table></div></section></>;
}
