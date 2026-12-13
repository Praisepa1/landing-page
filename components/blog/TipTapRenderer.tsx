import Image from "next/image";
import type { ReactNode } from "react";
import {
  validateTipTapContent,
  type TipTapBlockNode,
  type TipTapBlockquoteChild,
  type TipTapInlineNode,
  type TipTapListItemNode,
} from "../../lib/validations/tiptap";
import { isAllowedLinkUrl, isInternalLink } from "../../lib/validations/urls";
import { getVideoEmbedIframeSrc } from "../../lib/validations/video";

function renderInlineNodes(
  nodes: TipTapInlineNode[] | undefined,
  keyPrefix: string,
  siteUrl?: string,
): ReactNode {
  if (!nodes || nodes.length === 0) return null;

  return nodes.map((node, index) => {
    const key = `${keyPrefix}-i-${index}`;
    if (node.type === "hardBreak") {
      return <br key={key} />;
    }
    if (node.type !== "text") {
      return null;
    }

    let content: ReactNode = node.text;
    const marks = node.marks ?? [];

    for (let m = 0; m < marks.length; m += 1) {
      const mark = marks[m];
      const markKey = `${key}-m-${m}`;
      if (mark.type === "bold") {
        content = <strong key={markKey}>{content}</strong>;
      } else if (mark.type === "italic") {
        content = <em key={markKey}>{content}</em>;
      } else if (mark.type === "link" && mark.attrs?.href) {
        const href = mark.attrs.href;
        if (!isAllowedLinkUrl(href)) {
          continue;
        }
        if (isInternalLink(href, siteUrl)) {
          content = (
            <a
              key={markKey}
              href={href}
              className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
            >
              {content}
            </a>
          );
        } else {
          content = (
            <a
              key={markKey}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
            >
              {content}
            </a>
          );
        }
      }
    }

    return <span key={key}>{content}</span>;
  });
}

function renderListItem(
  item: TipTapListItemNode,
  key: string,
  siteUrl?: string,
): ReactNode {
  return (
    <li key={key} className="leading-7">
      {item.content.map((child, idx) =>
        renderBlockNode(child as TipTapBlockNode, `${key}-li-${idx}`, siteUrl),
      )}
    </li>
  );
}

function renderBlockNode(
  node: TipTapBlockNode | TipTapBlockquoteChild,
  key: string,
  siteUrl?: string,
): ReactNode {
  switch (node.type) {
    case "paragraph":
      return (
        <p key={key} className="my-4 leading-7 text-slate-800">
          {renderInlineNodes(node.content, key, siteUrl)}
        </p>
      );
    case "heading": {
      const level = node.attrs.level;
      const children = renderInlineNodes(node.content, key, siteUrl);
      if (level === 2) {
        return (
          <h2
            key={key}
            className="mt-8 mb-3 text-2xl font-bold tracking-tight text-slate-900"
          >
            {children}
          </h2>
        );
      }
      if (level === 3) {
        return (
          <h3
            key={key}
            className="mt-6 mb-2 text-xl font-semibold text-slate-900"
          >
            {children}
          </h3>
        );
      }
      return (
        <h4
          key={key}
          className="mt-5 mb-2 text-lg font-semibold text-slate-900"
        >
          {children}
        </h4>
      );
    }
    case "bulletList":
      return (
        <ul key={key} className="my-4 list-disc space-y-1.5 pl-6 text-slate-800">
          {node.content.map((item, idx) =>
            renderListItem(item, `${key}-ul-${idx}`, siteUrl),
          )}
        </ul>
      );
    case "orderedList":
      return (
        <ol
          key={key}
          start={node.attrs?.start}
          className="my-4 list-decimal space-y-1.5 pl-6 text-slate-800"
        >
          {node.content.map((item, idx) =>
            renderListItem(item, `${key}-ol-${idx}`, siteUrl),
          )}
        </ol>
      );
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="my-5 border-l-4 border-emerald-600 pl-4 text-slate-700 italic"
        >
          {node.content.map((child, idx) =>
            renderBlockNode(child, `${key}-bq-${idx}`, siteUrl),
          )}
        </blockquote>
      );
    case "codeBlock": {
      const codeText = (node.content ?? []).map((t) => t.text).join("");
      return (
        <pre
          key={key}
          className="my-5 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100"
        >
          <code>{codeText}</code>
        </pre>
      );
    }
    case "image": {
      const { src, alt, title } = node.attrs;
      return (
        <figure key={key} className="my-6">
          <Image
            src={src}
            alt={alt ?? ""}
            title={title ?? undefined}
            width={1200}
            height={800}
            sizes="(max-width: 768px) 100vw, 768px"
            className="max-h-[540px] h-auto w-full rounded-xl border border-slate-200 bg-slate-50 object-contain"
          />
          {alt ? (
            <figcaption className="mt-2 text-center text-xs text-slate-500">
              {alt}
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case "videoEmbed": {
      const { provider, id } = node.attrs;
      const iframeSrc = getVideoEmbedIframeSrc({ provider, id });
      const title =
        provider === "youtube"
          ? "Embedded YouTube video"
          : "Embedded Vimeo video";

      return (
        <div
          key={key}
          className="relative my-6 aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950"
        >
          <iframe
            src={iframeSrc}
            title={title}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
      );
    }
    default:
      return null;
  }
}

export function TipTapRenderer({
  content,
  supabaseUrl,
  siteUrl,
}: {
  content: unknown;
  supabaseUrl?: string;
  siteUrl?: string;
}) {
  const validated = validateTipTapContent(content, {
    supabaseUrl: supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
  });

  if (!validated.success) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Article content could not be rendered safely.
      </p>
    );
  }

  const resolvedSiteUrl = siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL;

  return (
    <div className="max-w-none text-base">
      {validated.data.content.map((node, index) =>
        renderBlockNode(node, `doc-${index}`, resolvedSiteUrl),
      )}
    </div>
  );
}
