"use client";

import { useEffect, useState } from "react";
import type { MediaRecord } from "../../lib/media/upload";

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (media: MediaRecord) => void;
  title?: string;
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  title = "Select or Upload Image",
}: MediaPickerModalProps) {
  const [tab, setTab] = useState<"library" | "upload">("library");
  const [items, setItems] = useState<MediaRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function fetchMedia() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch("/api/admin/media");
        const json = (await res.json()) as {
          ok?: boolean;
          items?: MediaRecord[];
          error?: string;
        };
        if (!res.ok || !json.ok) {
          if (active) {
            setLoadError(json.error ?? "Failed to load media library.");
          }
          return;
        }
        if (active) {
          setItems(json.items ?? []);
        }
      } catch {
        if (active) setLoadError("Could not reach media library.");
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchMedia();
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setUploadError("Please choose a JPEG, PNG, or WebP image.");
      return;
    }

    setUploading(true);
    setUploadError(null);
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

      const created = json.media;
      setItems((prev) => [created, ...prev]);
      setFile(null);
      setAltText("");
      onSelect(created);
      onClose();
    } catch {
      setUploadError("Network error while uploading image.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            Close
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-200 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab("library")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "library"
                ? "bg-emerald-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Media Library
          </button>
          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "upload"
                ? "bg-emerald-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Upload New Image
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "library" ? (
            loading ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Loading media...
              </p>
            ) : loadError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {loadError}
              </p>
            ) : items.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-600">
                  No uploaded images yet.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("upload")}
                  className="mt-3 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Upload your first image
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-emerald-600 hover:shadow-sm"
                  >
                    {item.public_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.public_url}
                        alt={item.alt_text ?? ""}
                        className="h-32 w-full bg-slate-100 object-cover"
                      />
                    ) : (
                      <div className="flex h-32 items-center justify-center bg-slate-100 text-xs text-slate-400">
                        No URL
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="truncate text-xs font-medium text-slate-800">
                        {item.alt_text || "No alt text"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {(item.size_bytes / 1024).toFixed(1)} KB ·{" "}
                        {item.mime_type.replace("image/", "").toUpperCase()}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <form onSubmit={handleUpload} className="space-y-4">
              {uploadError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {uploadError}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="picker-file"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Image File (JPEG, PNG, or WebP · Max 4 MB · Max 6000×6000 px)
                </label>
                <input
                  id="picker-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                />
              </div>

              <div>
                <label
                  htmlFor="picker-alt"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Alt Text
                </label>
                <input
                  id="picker-alt"
                  type="text"
                  maxLength={300}
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="Describe the image for screen readers"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {uploading ? "Uploading..." : "Upload & Insert"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
