"use client";

import { useState } from "react";

type Category = {
  id: string;
  nameEn: string;
  nameFr: string;
  slug: string;
  descriptionEn: string | null;
  descriptionFr: string | null;
  displayOrder: number;
  active: boolean;
  publicVisible: boolean;
  _count?: { products: number };
};

export function CategoryManagement({ initialCategories, locale }: { initialCategories: Category[]; locale: string }) {
  const [categories, setCategories] = useState(initialCategories);
  const [message, setMessage] = useState("");
  const fr = locale === "fr";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const id = String(values.id ?? "");
    const payload = {
      nameEn: String(values.nameEn ?? ""),
      nameFr: String(values.nameFr ?? ""),
      slug: String(values.slug ?? ""),
      descriptionEn: String(values.descriptionEn ?? ""),
      descriptionFr: String(values.descriptionFr ?? ""),
      displayOrder: Number(values.displayOrder ?? 0),
      active: values.active === "on",
      publicVisible: values.publicVisible === "on",
    };
    const response = await fetch(id ? "/api/admin/categories/" + id : "/api/admin/categories", {
      method: id ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’enregistrer la catégorie." : "Could not save category."));
      return;
    }
    setCategories((current) => id
      ? current.map((category) => category.id === id ? { ...category, ...body } : category)
      : [{ ...body, _count: { products: 0 } }, ...current]);
    setMessage(fr ? "Catégorie enregistrée." : "Category saved.");
    if (!id) form.reset();
  }

  async function archive(category: Category) {
    if (!window.confirm(fr ? "Archiver la catégorie " + category.nameFr + " ?" : "Archive category " + category.nameEn + "?")) return;
    const response = await fetch("/api/admin/categories/" + category.id, { method: "DELETE" });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error ?? (fr ? "Impossible d’archiver la catégorie." : "Could not archive category."));
      return;
    }
    setCategories((current) => current.map((item) => item.id === category.id ? { ...item, active: false, publicVisible: false } : item));
    setMessage(fr ? "Catégorie archivée." : "Category archived.");
  }

  function editor(category?: Category) {
    return <form className="panel category-editor" onSubmit={save}>
      {category && <input type="hidden" name="id" value={category.id} />}
      <label>{fr ? "Nom anglais" : "English name"}<input name="nameEn" required maxLength={120} defaultValue={category?.nameEn ?? ""} /></label>
      <label>{fr ? "Nom français" : "French name"}<input name="nameFr" required maxLength={120} defaultValue={category?.nameFr ?? ""} /></label>
      <label>Slug<input name="slug" required maxLength={140} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" defaultValue={category?.slug ?? ""} placeholder="personal-care" /></label>
      <label>{fr ? "Description anglais" : "English description"}<textarea name="descriptionEn" rows={2} maxLength={2000} defaultValue={category?.descriptionEn ?? ""} /></label>
      <label>{fr ? "Description français" : "French description"}<textarea name="descriptionFr" rows={2} maxLength={2000} defaultValue={category?.descriptionFr ?? ""} /></label>
      <label>{fr ? "Ordre d’affichage" : "Display order"}<input name="displayOrder" type="number" min="0" max="10000" defaultValue={category?.displayOrder ?? categories.length + 1} /></label>
      <label className="category-flag"><input name="active" type="checkbox" defaultChecked={category?.active ?? true} />{fr ? "Catégorie active" : "Category active"}</label>
      <label className="category-flag"><input name="publicVisible" type="checkbox" defaultChecked={category?.publicVisible ?? true} />{fr ? "Visible sur le site public" : "Visible on public website"}</label>
      <button className="button">{category ? (fr ? "Enregistrer" : "Save changes") : (fr ? "Créer la catégorie" : "Create category")}</button>
      {category && category.active && <button type="button" className="button user-action-delete" onClick={() => void archive(category)}>{fr ? "Archiver" : "Archive"}</button>}
    </form>;
  }

  return <>
    <section className="panel category-create-section">
      <h2>{fr ? "Ajouter une catégorie" : "Add category"}</h2>
      {editor()}
    </section>
    <section className="panel category-list-section">
      <h2>{fr ? "Catégories existantes" : "Existing categories"}</h2>
      {categories.map((category) => <details className="category-row" key={category.id}>
        <summary><span>{fr ? category.nameFr : category.nameEn}</span><small>{category.slug} · {category._count?.products ?? 0} {fr ? "produits" : "products"} · {category.active ? (fr ? "Active" : "Active") : (fr ? "Archivée" : "Archived")}</small></summary>
        {editor(category)}
      </details>)}
      {categories.length === 0 && <p className="muted">{fr ? "Aucune catégorie." : "No categories yet."}</p>}
    </section>
    {message && <p role="status" className="panel">{message}</p>}
  </>;
}
