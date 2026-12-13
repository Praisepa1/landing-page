"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteMediaAction,
  updateMediaAltAction,
} from "../../app/admin/media/actions";
import type { MediaRecord } from "../../lib/media/upload";

export function MediaLibraryClient({
  initialItems,
}: {
  initialItems: MediaRecord[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [items, setItems] = useState<MediaRecord[]>(initialItems);
  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [editingAltValue, setEditingAltValue] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!file) {
      setUploadError("Please select a JPEG, PNG, or WebP image.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    setStatusMessage(null);
    setActionError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (altText.trim()) {
        formData.append("alt_text", altText.trim());
      }

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        media?: MediaRecord;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.media) {
        setUploadError(json.error ?? "Upload failed.");
        return;
      }

      setItems((prev) => [json.media!, ...prev]);
      setFile(null);
      setAltText("");
      form.reset();
      setStatusMessage("Image uploaded.");
      router.refresh();
    } catch {
      setUploadError("Network error during upload.");
    } finally {
      setUploading(false);
    }
  }

  function handleSaveAlt(mediaId: string) {
    setActionError(null);
    setStatusMessage(null);
    startTransition(async () => {
      const res = await updateMediaAltAction(mediaId, editingAltValue);
      if (!res.ok) {
        setActionError(res.error ?? "Failed to update alt text.");
        return;
      }
      setItems((prev) =>
        prev.map((m) =>
          m.id === mediaId
            ? { ...m, alt_text: editingAltValue.trim() || null }
            : m,
        ),
      );
      setEditingAltId(null);
      setStatusMessage("Alt text updated.");
      router.refresh();
    });
  }

  function handleDelete(item: MediaRecord) {
    if (!window.confirm("Delete this image from storage and the media library?")) {
      return;
    }
    setActionError(null);
    setStatusMessage(null);
    startTransition(async () => {
      const res = await deleteMediaAction(item.id);
      if (!res.ok) {
        setActionError(res.error ?? "Could not delete image.");
        return;
      }
      setItems((prev) => prev.filter((m) => m.id !== item.id));
      setStatusMessage("Image deleted.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Upload Image</h2>
        <p className="mt-1 text-xs text-slate-500">
          JPEG, PNG, or WebP only · Hard 4 MB limit · Max 6000×6000 px.
        </p>

        <form onSubmit={handleUpload} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="media-file"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Image File
            </label>
            <input
              id="media-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
            />
          </div>

          <div>
            <label
              htmlFor="media-alt"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Alt Text
            </label>
            <input
              id="media-alt"
              type="text"
              maxLength={300}
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Descriptive alt text"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={uploading}
              className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "Upload Image"}
            </button>
          </div>
        </form>

        {uploadError ? (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {uploadError}
          </p>
        ) : null}
      </section>

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {statusMessage}
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Uploaded Media ({items.length})
          </h2>
        </div>

        {items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No images uploaded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {item.public_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={item.public_url}
                    alt={item.alt_text ?? ""}
                    className="h-44 w-full bg-slate-100 object-cover"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-slate-100 text-xs text-slate-400">
                    No URL
                  </div>
                )}

                <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {item.mime_type.replace("image/", "").toUpperCase()} ·{" "}
                        {(item.size_bytes / 1024).toFixed(1)} KB
                      </span>
                      <span>
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    {editingAltId === item.id ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          maxLength={300}
                          value={editingAltValue}
                          onChange={(e) => setEditingAltValue(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                          placeholder="Alt text"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleSaveAlt(item.id)}
                            className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAltId(null)}
                            className="rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-700">
                        <span className="font-semibold">Alt:</span>{" "}
                        {item.alt_text || (
                          <span className="text-slate-400">None</span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAltId(item.id);
                        setEditingAltValue(item.alt_text ?? "");
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit Alt
                    </button>
                    {item.public_url ? (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(item.public_url!);
                          setStatusMessage("Copied media URL to clipboard.");
                        }}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Copy URL
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDelete(item)}
                      className="ml-auto rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
