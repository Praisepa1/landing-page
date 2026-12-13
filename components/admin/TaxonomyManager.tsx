"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createCategoryAction,
  createTagAction,
  deleteCategoryAction,
  deleteTagAction,
  updateCategoryAction,
  updateTagAction,
} from "../../app/admin/taxonomy/actions";
import type {
  CategoryWithCount,
  TagWithCount,
} from "../../lib/taxonomy/service";
import { slugify } from "../../lib/validations/article";

export function TaxonomyManager({
  initialCategories,
  initialTags,
}: {
  initialCategories: CategoryWithCount[];
  initialTags: TagWithCount[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catDesc, setCatDesc] = useState("");

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatSlug, setEditCatSlug] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");

  const [tagName, setTagName] = useState("");
  const [tagSlug, setTagSlug] = useState("");
  const [tagSlugTouched, setTagSlugTouched] = useState(false);

  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState("");
  const [editTagSlug, setEditTagSlug] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await createCategoryAction({
        name: catName,
        slug: catSlug,
        description: catDesc,
      });
      if (!res.ok) {
        setError(res.error ?? "Failed to create category.");
        return;
      }
      setCatName("");
      setCatSlug("");
      setCatSlugTouched(false);
      setCatDesc("");
      setNotice("Category created.");
      router.refresh();
    });
  }

  function handleSaveCategory(id: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await updateCategoryAction(id, {
        name: editCatName,
        slug: editCatSlug,
        description: editCatDesc,
      });
      if (!res.ok) {
        setError(res.error ?? "Failed to update category.");
        return;
      }
      setEditingCatId(null);
      setNotice("Category updated.");
      router.refresh();
    });
  }

  function handleDeleteCategory(cat: CategoryWithCount) {
    if (cat.articleCount > 0) {
      setError(
        `Cannot delete "${cat.name}" while ${cat.articleCount} article(s) reference it. Reassign them first.`,
      );
      return;
    }
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await deleteCategoryAction(cat.id);
      if (!res.ok) {
        setError(res.error ?? "Failed to delete category.");
        return;
      }
      setNotice("Category deleted.");
      router.refresh();
    });
  }

  function handleCreateTag(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await createTagAction({ name: tagName, slug: tagSlug });
      if (!res.ok) {
        setError(res.error ?? "Failed to create tag.");
        return;
      }
      setTagName("");
      setTagSlug("");
      setTagSlugTouched(false);
      setNotice("Tag created.");
      router.refresh();
    });
  }

  function handleSaveTag(id: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await updateTagAction(id, {
        name: editTagName,
        slug: editTagSlug,
      });
      if (!res.ok) {
        setError(res.error ?? "Failed to update tag.");
        return;
      }
      setEditingTagId(null);
      setNotice("Tag updated.");
      router.refresh();
    });
  }

  function handleDeleteTag(tag: TagWithCount) {
    const prompt =
      tag.articleCount > 0
        ? `Delete tag "${tag.name}"? It will be removed from ${tag.articleCount} article(s).`
        : `Delete tag "${tag.name}"?`;
    if (!window.confirm(prompt)) return;

    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await deleteTagAction(tag.id);
      if (!res.ok) {
        setError(res.error ?? "Failed to delete tag.");
        return;
      }
      setNotice("Tag deleted.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Categories</h2>
            <p className="mt-1 text-xs text-slate-500">
              Categories in use by articles cannot be deleted until articles are
              reassigned.
            </p>
          </div>

          <form onSubmit={handleCreateCategory} className="space-y-3 border-b border-slate-200 pb-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                maxLength={80}
                value={catName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCatName(val);
                  if (!catSlugTouched) setCatSlug(slugify(val));
                }}
                placeholder="Category name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                required
                maxLength={80}
                value={catSlug}
                onChange={(e) => {
                  setCatSlugTouched(true);
                  setCatSlug(e.target.value);
                }}
                placeholder="category-slug"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <input
              type="text"
              maxLength={300}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Add Category
            </button>
          </form>

          <ul className="divide-y divide-slate-200">
            {initialCategories.map((cat) => (
              <li key={cat.id} className="py-3">
                {editingCatId === cat.id ? (
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editCatName}
                        onChange={(e) => setEditCatName(e.target.value)}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        value={editCatSlug}
                        onChange={(e) => setEditCatSlug(e.target.value)}
                        className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      value={editCatDesc}
                      onChange={(e) => setEditCatDesc(e.target.value)}
                      placeholder="Description"
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSaveCategory(cat.id)}
                        className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        className="rounded-md px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {cat.name}{" "}
                        <span className="ml-1 text-xs font-normal text-slate-500">
                          ({cat.articleCount} article
                          {cat.articleCount === 1 ? "" : "s"})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">/{cat.slug}</p>
                      {cat.description ? (
                        <p className="mt-1 text-xs text-slate-600">
                          {cat.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditCatName(cat.name);
                          setEditCatSlug(cat.slug);
                          setEditCatDesc(cat.description ?? "");
                        }}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={isPending || cat.articleCount > 0}
                        title={
                          cat.articleCount > 0
                            ? "Reassign articles before deleting this category"
                            : "Delete category"
                        }
                        onClick={() => handleDeleteCategory(cat)}
                        className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Tags</h2>
            <p className="mt-1 text-xs text-slate-500">
              Assign tags to articles in the editor. Deleting a tag unlinks it
              from articles.
            </p>
          </div>

          <form onSubmit={handleCreateTag} className="space-y-3 border-b border-slate-200 pb-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                maxLength={60}
                value={tagName}
                onChange={(e) => {
                  const val = e.target.value;
                  setTagName(val);
                  if (!tagSlugTouched) setTagSlug(slugify(val));
                }}
                placeholder="Tag name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <input
                type="text"
                required
                maxLength={60}
                value={tagSlug}
                onChange={(e) => {
                  setTagSlugTouched(true);
                  setTagSlug(e.target.value);
                }}
                placeholder="tag-slug"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Add Tag
            </button>
          </form>

          {initialTags.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No tags created yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {initialTags.map((tag) => (
                <li key={tag.id} className="py-3">
                  {editingTagId === tag.id ? (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editTagName}
                          onChange={(e) => setEditTagName(e.target.value)}
                          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                        <input
                          type="text"
                          value={editTagSlug}
                          onChange={(e) => setEditTagSlug(e.target.value)}
                          className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleSaveTag(tag.id)}
                          className="rounded-md bg-emerald-700 px-3 py-1 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTagId(null)}
                          className="rounded-md px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {tag.name}{" "}
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            ({tag.articleCount} article
                            {tag.articleCount === 1 ? "" : "s"})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">/{tag.slug}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTagId(tag.id);
                            setEditTagName(tag.name);
                            setEditTagSlug(tag.slug);
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDeleteTag(tag)}
                          className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
