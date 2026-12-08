"use client";

import { useMemo, useState } from "react";
import { PasswordVisibilityInput } from "@/components/password-visibility-input";

type UserRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  telephone: string;
  jobTitle: string;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: { id: string; name: string }[];
};
type Role = { id: string; name: string };

export function UserManagement({
  locale, initialUsers, roles, canCreate, canEdit, canDelete,
}: {
  locale: string;
  initialUsers: UserRow[];
  roles: Role[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [users, setUsers] = useState(initialUsers);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const fr = locale === "fr";
  const filtered = useMemo(
    () => users.filter((user) => (user.firstName + " " + user.lastName + " " + user.email).toLowerCase().includes(query.toLowerCase())),
    [users, query],
  );

  async function toggle(user: UserRow) {
    if (user.active && !window.confirm(fr ? "Désactiver le compte de " + user.firstName + " " + user.lastName + " ?" : "Deactivate " + user.firstName + " " + user.lastName + "?")) return;
    const response = await fetch("/api/admin/users/" + user.id, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ active: !user.active }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error);
      return;
    }
    setUsers((current) => current.map((item) => item.id === user.id ? { ...item, active: !user.active } : item));
    setMessage(fr ? "Statut du compte mis à jour." : "Account status updated.");
  }

  async function resetPassword(user: UserRow) {
    if (!window.confirm(fr ? "Réinitialiser le mot de passe de " + user.firstName + " " + user.lastName + " ?" : "Reset the password for " + user.firstName + " " + user.lastName + "?")) return;
    const response = await fetch("/api/admin/users/" + user.id, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ resetPassword: true }),
    });
    const body = await response.json();
    setMessage(response.ok ? (fr ? "Mot de passe temporaire" : "Temporary password") + " (" + user.email + "): " + body.temporaryPassword : body.error);
  }

  async function deleteAccount(user: UserRow) {
    const approved = window.confirm(fr
      ? "Supprimer l’accès de " + user.firstName + " " + user.lastName + " (" + user.email + ") ? Cette action est irréversible. L’historique professionnel sera conservé."
      : "Delete the account access for " + user.firstName + " " + user.lastName + " (" + user.email + ")? This cannot be undone. Business and audit history will be retained.");
    if (!approved) return;
    const response = await fetch("/api/admin/users/" + user.id, { method: "DELETE" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? "Could not delete account.");
      return;
    }
    setUsers((current) => current.filter((item) => item.id !== user.id));
    setMessage(body.authIdentityRemoved
      ? (fr ? "Compte supprimé de la liste et identité Supabase révoquée." : "Account removed from the list and Supabase identity revoked.")
      : (fr ? "Compte ODEM supprimé de la liste, mais l’identité Supabase n’a pas pu être supprimée." : "ODEM account removed from the list, but the Supabase identity could not be removed."));
  }

  async function create(formData: FormData) {
    const password = String(formData.get("password") ?? "");
    const passwordConfirm = String(formData.get("passwordConfirm") ?? "");
    if (password !== passwordConfirm) {
      setMessage(fr ? "Les mots de passe ne correspondent pas." : "Passwords do not match.");
      return;
    }
    const payload = {
      firstName: formData.get("firstName"),
      lastName: formData.get("lastName"),
      email: formData.get("email"),
      telephone: formData.get("telephone"),
      jobTitle: formData.get("jobTitle"),
      password,
      passwordConfirm,
      roleIds: formData.getAll("roleIds").map(String),
    };
    const response = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? "Could not create user.");
      return;
    }
    (document.getElementById("create-employee-form") as HTMLFormElement | null)?.reset();
    setMessage(fr ? "Compte créé avec le mot de passe choisi." : "Account created with the chosen password.");
    setUsers((current) => [{
      ...body.user,
      telephone: String(payload.telephone ?? ""),
      jobTitle: String(payload.jobTitle ?? ""),
      lastLoginAt: null,
      roles: roles.filter((role) => payload.roleIds.includes(role.id)),
    }, ...current]);
  }

  const fieldLabels = [
    ["firstName", fr ? "Prénom" : "First name"],
    ["lastName", fr ? "Nom" : "Last name"],
    ["email", "Email"],
    ["telephone", fr ? "Téléphone" : "Telephone"],
    ["jobTitle", fr ? "Poste" : "Job title"],
  ] as const;
  const headers = [
    fr ? "Nom" : "Name",
    "Email",
    fr ? "Poste" : "Job title",
    fr ? "Rôles" : "Roles",
    fr ? "Statut" : "Status",
    fr ? "Dernière connexion" : "Last login",
    fr ? "Création" : "Created",
    ...(canEdit || canDelete ? [fr ? "Action" : "Action"] : []),
  ];

  return <>
    <div className="panel user-management-toolbar">
      <input
        aria-label={fr ? "Rechercher" : "Search employees"}
        placeholder={fr ? "Rechercher nom ou e-mail" : "Search name or email"}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {canCreate && <details>
        <summary className="button">{fr ? "Ajouter un employé" : "Add employee"}</summary>
        <form id="create-employee-form" action={create} className="panel employee-create-form">
          <div className="grid">
            {fieldLabels.map(([name, label]) => <label key={name}>
              {label}
              <input name={name} required={name !== "telephone" && name !== "jobTitle"} type={name === "email" ? "email" : "text"} />
            </label>)}
          </div>
          <label htmlFor="new-employee-password">{fr ? "Mot de passe initial" : "Initial password"}</label>
          <PasswordVisibilityInput locale={locale} id="new-employee-password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" />
          <p className="muted">{fr ? "Utilisez au moins 12 caractères." : "Use at least 12 characters."}</p>
          <label htmlFor="new-employee-password-confirm">{fr ? "Confirmer le mot de passe" : "Confirm password"}</label>
          <PasswordVisibilityInput locale={locale} id="new-employee-password-confirm" name="passwordConfirm" required minLength={12} maxLength={128} autoComplete="new-password" />
          <label htmlFor="new-employee-role">{fr ? "Rôle" : "Role"}</label>
          <select id="new-employee-role" name="roleIds" required defaultValue="">
            <option value="" disabled>{fr ? "Choisir un rôle" : "Choose a role"}</option>
            {roles.filter((role) => role.name !== "Super Administrator").map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
          <button className="button employee-create-submit">{fr ? "Créer le compte" : "Create account"}</button>
        </form>
      </details>}
    </div>

    <div className="panel" style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", textAlign: "left", borderCollapse: "collapse" }}>
        <thead><tr>{headers.map((header) => <th key={header} style={{ padding: 12, borderBottom: "1px solid #ddd" }}>{header}</th>)}</tr></thead>
        <tbody>{filtered.map((user) => <tr key={user.id}>
          {[
            user.firstName + " " + user.lastName,
            user.email,
            user.jobTitle || "—",
            user.roles.map((role) => role.name).join(", "),
            user.active ? (fr ? "Actif" : "Active") : (fr ? "Inactif" : "Inactive"),
            user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString(locale) : "—",
            new Date(user.createdAt).toLocaleDateString(locale),
          ].map((value, index) => <td key={index} style={{ padding: 12, borderBottom: "1px solid #eee" }}>{value}</td>)}
          {(canEdit || canDelete) && <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
            <div className="user-row-actions">
              {canEdit && <>
                <button className={"button user-action-button " + (user.active ? "user-action-deactivate" : "user-action-activate")} onClick={() => void toggle(user)}>
                  {user.active ? (fr ? "Désactiver" : "Deactivate") : (fr ? "Activer" : "Activate")}
                </button>
                <button className="button user-action-button user-action-reset" onClick={() => void resetPassword(user)}>{fr ? "Réinitialiser" : "Reset password"}</button>
              </>}
              {canDelete && <button className="button user-action-button user-action-delete" onClick={() => void deleteAccount(user)}>{fr ? "Supprimer" : "Delete account"}</button>}
            </div>
          </td>}
        </tr>)}</tbody>
      </table>
      {filtered.length === 0 && <p className="muted">{fr ? "Aucun employé trouvé." : "No employees found."}</p>}
    </div>
    {message && <p role="status" className="panel">{message}</p>}
  </>;
}
