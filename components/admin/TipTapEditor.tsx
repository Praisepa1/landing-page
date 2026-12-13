"use client";

import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useState } from "react";
import type { MediaRecord } from "../../lib/media/upload";
import { isAllowedLinkUrl } from "../../lib/validations/urls";
import { parseVideoUrl } from "../../lib/validations/video";
import { MediaPickerModal } from "./MediaPickerModal";
import { VideoEmbed } from "./extensions/VideoEmbed";

interface TipTapEditorProps {
  initialContent: JSONContent;
  onChange: (content: JSONContent) => void;
}

export function TipTapEditor({ initialContent, onChange }: TipTapEditorProps) {
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [videoError, setVideoError] = useState<string | null>(null);

  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [altModalOpen, setAltModalOpen] = useState(false);
  const [imageAltInput, setImageAltInput] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        strike: false,
        underline: false,
        code: false,
        horizontalRule: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          protocols: ["http", "https", "mailto"],
          HTMLAttributes: {
            rel: null,
            target: null,
            class: "text-emerald-700 underline underline-offset-2",
          },
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      VideoEmbed,
    ],
    content: initialContent,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          "min-h-[340px] px-4 py-3 text-sm leading-7 text-slate-900 focus:outline-none [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mt-4 [&_h4]:mb-1.5 [&_h4]:text-lg [&_h4]:font-semibold [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:border-emerald-600 [&_blockquote]:pl-4 [&_blockquote]:italic [&_pre]:my-4 [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100 [&_pre]:overflow-x-auto [&_p]:my-2.5 [&_img]:my-4 [&_img]:max-h-[460px] [&_img]:rounded-xl [&_img]:border [&_img]:border-slate-200",
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      onChange(currentEditor.getJSON());
    },
  });

  if (!editor) {
    return (
      <div className="min-h-[380px] rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
        Loading editor...
      </div>
    );
  }

  function openLinkPrompt() {
    if (!editor) return;
    const existingHref = editor.getAttributes("link").href;
    setLinkUrlInput(typeof existingHref === "string" ? existingHref : "");
    setLinkError(null);
    setVideoModalOpen(false);
    setAltModalOpen(false);
    setLinkModalOpen((open) => !open);
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = linkUrlInput.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkModalOpen(false);
      return;
    }
    if (!isAllowedLinkUrl(trimmed)) {
      setLinkError(
        "Link must use http://, https://, mailto:, or a root-relative / path.",
      );
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
    setLinkModalOpen(false);
    setLinkError(null);
  }

  function openVideoPrompt() {
    setVideoUrlInput("");
    setVideoError(null);
    setLinkModalOpen(false);
    setAltModalOpen(false);
    setVideoModalOpen((open) => !open);
  }

  function insertVideoEmbed() {
    if (!editor) return;
    const parsed = parseVideoUrl(videoUrlInput);
    if (!parsed) {
      setVideoError(
        "Enter a valid https:// YouTube or Vimeo video URL (e.g. youtube.com/watch?v=..., youtu.be/..., vimeo.com/...).",
      );
      return;
    }
    editor.chain().focus().setVideoEmbed(parsed).run();
    setVideoModalOpen(false);
    setVideoUrlInput("");
    setVideoError(null);
  }

  function handleSelectMedia(media: MediaRecord) {
    if (!editor || !media.public_url) return;
    editor
      .chain()
      .focus()
      .setImage({
        src: media.public_url,
        alt: media.alt_text ?? "",
      })
      .run();
  }

  function openAltPrompt() {
    if (!editor || !editor.isActive("image")) return;
    const currentAlt = editor.getAttributes("image").alt;
    setImageAltInput(typeof currentAlt === "string" ? currentAlt : "");
    setLinkModalOpen(false);
    setVideoModalOpen(false);
    setAltModalOpen((open) => !open);
  }

  function applyImageAlt() {
    if (!editor || !editor.isActive("image")) return;
    editor
      .chain()
      .focus()
      .updateAttributes("image", { alt: imageAltInput.trim() })
      .run();
    setAltModalOpen(false);
  }

  function toolbarBtnClass(active: boolean) {
    return `rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
      active
        ? "bg-emerald-700 text-white"
        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
    }`;
  }

  const imageSelected = editor.isActive("image");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
      <div
        role="toolbar"
        aria-label="Article formatting toolbar"
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2"
      >
        <button
          type="button"
          onClick={() => editor.chain().focus().setParagraph().run()}
          className={toolbarBtnClass(editor.isActive("paragraph"))}
        >
          P
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
          className={toolbarBtnClass(editor.isActive("heading", { level: 2 }))}
        >
          H2
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 3 }).run()
          }
          className={toolbarBtnClass(editor.isActive("heading", { level: 3 }))}
        >
          H3
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 4 }).run()
          }
          className={toolbarBtnClass(editor.isActive("heading", { level: 4 }))}
        >
          H4
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={toolbarBtnClass(editor.isActive("bold"))}
        >
          Bold
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={toolbarBtnClass(editor.isActive("italic"))}
        >
          Italic
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />

        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={toolbarBtnClass(editor.isActive("bulletList"))}
        >
          Bullet List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={toolbarBtnClass(editor.isActive("orderedList"))}
        >
          Ordered List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={toolbarBtnClass(editor.isActive("blockquote"))}
        >
          Quote
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={toolbarBtnClass(editor.isActive("codeBlock"))}
        >
          Code Block
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />

        <button
          type="button"
          onClick={openLinkPrompt}
          className={toolbarBtnClass(editor.isActive("link") || linkModalOpen)}
        >
          Link
        </button>
        <button
          type="button"
          onClick={() => {
            setLinkModalOpen(false);
            setVideoModalOpen(false);
            setAltModalOpen(false);
            setImagePickerOpen(true);
          }}
          className={toolbarBtnClass(imagePickerOpen)}
        >
          Image
        </button>
        {imageSelected ? (
          <button
            type="button"
            onClick={openAltPrompt}
            className={toolbarBtnClass(altModalOpen)}
          >
            Edit Image Alt
          </button>
        ) : null}
        <button
          type="button"
          onClick={openVideoPrompt}
          className={toolbarBtnClass(videoModalOpen)}
        >
          Embed video
        </button>

        <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />

        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          Redo
        </button>
      </div>

      {linkModalOpen ? (
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={linkUrlInput}
              onChange={(e) => setLinkUrlInput(e.target.value)}
              placeholder="https://example.com or /blog/post"
              className="min-w-[240px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={applyLink}
              className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Apply Link
            </button>
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setLinkModalOpen(false);
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Remove
            </button>
            <button
              type="button"
              onClick={() => setLinkModalOpen(false)}
              className="rounded-md px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
          {linkError ? (
            <p className="mt-1.5 text-xs text-red-600">{linkError}</p>
          ) : null}
        </div>
      ) : null}

      {altModalOpen ? (
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={300}
              value={imageAltInput}
              onChange={(e) => setImageAltInput(e.target.value)}
              placeholder="Alt text for this image instance"
              className="min-w-[240px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={applyImageAlt}
              className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Update Alt Text
            </button>
            <button
              type="button"
              onClick={() => setAltModalOpen(false)}
              className="rounded-md px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {videoModalOpen ? (
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={videoUrlInput}
              onChange={(e) => setVideoUrlInput(e.target.value)}
              placeholder="Paste YouTube or Vimeo URL (https://...)"
              className="min-w-[260px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={insertVideoEmbed}
              className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Insert Video
            </button>
            <button
              type="button"
              onClick={() => setVideoModalOpen(false)}
              className="rounded-md px-2 py-1.5 text-xs text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>
          {videoError ? (
            <p className="mt-1.5 text-xs text-red-600">{videoError}</p>
          ) : null}
        </div>
      ) : null}

      <EditorContent editor={editor} />

      <MediaPickerModal
        open={imagePickerOpen}
        onClose={() => setImagePickerOpen(false)}
        onSelect={handleSelectMedia}
        title="Insert Article Image"
      />
    </div>
  );
}
