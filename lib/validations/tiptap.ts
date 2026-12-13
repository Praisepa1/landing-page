import { z } from "zod";
import { isAllowedBlogMediaUrl, isAllowedLinkUrl } from "./urls.ts";
import { videoEmbedAttrsSchema } from "./video.ts";

export const TIPTAP_MAX_BYTES = 500 * 1024;
export const TIPTAP_MAX_DEPTH = 20;
export const TIPTAP_MAX_NODES = 5000;

const boldMarkSchema = z.object({
  type: z.literal("bold"),
});

const italicMarkSchema = z.object({
  type: z.literal("italic"),
});

// Client-sent rel and target are intentionally omitted so Zod strips them;
// the renderer computes rel/target safely based on internal vs external href.
const linkMarkSchema = z.object({
  type: z.literal("link"),
  attrs: z.object({
    href: z
      .string()
      .trim()
      .refine((href) => isAllowedLinkUrl(href), {
        message: "Link URL must use http, https, mailto, or a relative / path.",
      }),
  }),
});

export const tiptapMarkSchema = z.discriminatedUnion("type", [
  boldMarkSchema,
  italicMarkSchema,
  linkMarkSchema,
]);

const textNodeSchema = z.object({
  type: z.literal("text"),
  text: z.string(),
  marks: z.array(tiptapMarkSchema).optional(),
});

const hardBreakNodeSchema = z.object({
  type: z.literal("hardBreak"),
});

export const tiptapInlineNodeSchema = z.discriminatedUnion("type", [
  textNodeSchema,
  hardBreakNodeSchema,
]);

const paragraphNodeSchema = z.object({
  type: z.literal("paragraph"),
  content: z.array(tiptapInlineNodeSchema).optional(),
});

const headingNodeSchema = z.object({
  type: z.literal("heading"),
  attrs: z.object({
    level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  }),
  content: z.array(tiptapInlineNodeSchema).optional(),
});

const codeBlockNodeSchema = z.object({
  type: z.literal("codeBlock"),
  attrs: z
    .object({
      language: z.string().max(40).nullable().optional(),
    })
    .optional(),
  content: z
    .array(
      z.object({
        type: z.literal("text"),
        text: z.string(),
      }),
    )
    .optional(),
});

const videoEmbedNodeSchema = z.object({
  type: z.literal("videoEmbed"),
  attrs: videoEmbedAttrsSchema,
});

export function createImageNodeSchema(supabaseUrl?: string) {
  return z.object({
    type: z.literal("image"),
    attrs: z.object({
      src: z
        .string()
        .trim()
        .refine((src) => isAllowedBlogMediaUrl(src, supabaseUrl), {
          message:
            "Image URL must use this project's /storage/v1/object/public/blog-media/ prefix.",
        }),
      alt: z.string().max(300).nullable().optional(),
      title: z.string().max(200).nullable().optional(),
    }),
  });
}

export interface TipTapMark {
  type: "bold" | "italic" | "link";
  attrs?: { href: string };
}

export type TipTapInlineNode =
  | { type: "text"; text: string; marks?: TipTapMark[] }
  | { type: "hardBreak" };

export type TipTapBlockNode =
  | { type: "paragraph"; content?: TipTapInlineNode[] }
  | { type: "heading"; attrs: { level: 2 | 3 | 4 }; content?: TipTapInlineNode[] }
  | { type: "bulletList"; content: TipTapListItemNode[] }
  | {
      type: "orderedList";
      attrs?: { start?: number };
      content: TipTapListItemNode[];
    }
  | { type: "blockquote"; content: TipTapBlockquoteChild[] }
  | {
      type: "codeBlock";
      attrs?: { language?: string | null };
      content?: { type: "text"; text: string }[];
    }
  | {
      type: "image";
      attrs: { src: string; alt?: string | null; title?: string | null };
    }
  | {
      type: "videoEmbed";
      attrs: { provider: "youtube" | "vimeo"; id: string };
    };

export type TipTapListItemNode = {
  type: "listItem";
  content: (
    | { type: "paragraph"; content?: TipTapInlineNode[] }
    | { type: "bulletList"; content: TipTapListItemNode[] }
    | {
        type: "orderedList";
        attrs?: { start?: number };
        content: TipTapListItemNode[];
      }
  )[];
};

export type TipTapBlockquoteChild =
  | { type: "paragraph"; content?: TipTapInlineNode[] }
  | { type: "heading"; attrs: { level: 2 | 3 | 4 }; content?: TipTapInlineNode[] }
  | { type: "bulletList"; content: TipTapListItemNode[] }
  | {
      type: "orderedList";
      attrs?: { start?: number };
      content: TipTapListItemNode[];
    }
  | {
      type: "codeBlock";
      attrs?: { language?: string | null };
      content?: { type: "text"; text: string }[];
    };

export interface TipTapDocument {
  type: "doc";
  content: TipTapBlockNode[];
}

export function createTipTapDocSchema(supabaseUrl?: string) {
  const imageNodeSchema = createImageNodeSchema(supabaseUrl);

  const listItemNodeSchema: z.ZodType<TipTapListItemNode> = z.lazy(() =>
    z.object({
      type: z.literal("listItem"),
      content: z
        .array(
          z.union([
            paragraphNodeSchema,
            bulletListNodeSchema,
            orderedListNodeSchema,
          ]),
        )
        .min(1),
    }),
  );

  const bulletListNodeSchema: z.ZodType<{
    type: "bulletList";
    content: TipTapListItemNode[];
  }> = z.lazy(() =>
    z.object({
      type: z.literal("bulletList"),
      content: z.array(listItemNodeSchema).min(1),
    }),
  );

  const orderedListNodeSchema: z.ZodType<{
    type: "orderedList";
    attrs?: { start?: number };
    content: TipTapListItemNode[];
  }> = z.lazy(() =>
    z.object({
      type: z.literal("orderedList"),
      attrs: z
        .object({
          start: z.number().int().min(1).optional(),
        })
        .optional(),
      content: z.array(listItemNodeSchema).min(1),
    }),
  );

  const blockquoteNodeSchema: z.ZodType<{
    type: "blockquote";
    content: TipTapBlockquoteChild[];
  }> = z.lazy(() =>
    z.object({
      type: z.literal("blockquote"),
      content: z
        .array(
          z.union([
            paragraphNodeSchema,
            headingNodeSchema,
            bulletListNodeSchema,
            orderedListNodeSchema,
            codeBlockNodeSchema,
          ]),
        )
        .min(1),
    }),
  );

  const blockNodeSchema: z.ZodType<TipTapBlockNode> = z.union([
    paragraphNodeSchema,
    headingNodeSchema,
    bulletListNodeSchema,
    orderedListNodeSchema,
    blockquoteNodeSchema,
    codeBlockNodeSchema,
    imageNodeSchema,
    videoEmbedNodeSchema,
  ]);

  return z.object({
    type: z.literal("doc"),
    content: z.array(blockNodeSchema),
  });
}

function measureTreeLimits(
  node: unknown,
  depth = 1,
  state = { count: 0 },
): { maxDepth: number; count: number } {
  state.count += 1;
  if (state.count > TIPTAP_MAX_NODES || depth > TIPTAP_MAX_DEPTH) {
    return { maxDepth: depth, count: state.count };
  }

  let maxDepth = depth;
  if (node && typeof node === "object" && "content" in node) {
    const content = (node as { content?: unknown }).content;
    if (Array.isArray(content)) {
      for (const child of content) {
        const res = measureTreeLimits(child, depth + 1, state);
        if (res.maxDepth > maxDepth) maxDepth = res.maxDepth;
        if (state.count > TIPTAP_MAX_NODES || maxDepth > TIPTAP_MAX_DEPTH) {
          break;
        }
      }
    }
  }
  return { maxDepth, count: state.count };
}

export type TipTapValidationResult =
  | { success: true; data: TipTapDocument }
  | { success: false; error: string };

export function validateTipTapContent(
  rawDoc: unknown,
  options?: { supabaseUrl?: string },
): TipTapValidationResult {
  if (!rawDoc || typeof rawDoc !== "object") {
    return { success: false, error: "Article content must be a JSON object." };
  }

  const serializedBytes = new TextEncoder().encode(
    JSON.stringify(rawDoc),
  ).length;
  if (serializedBytes > TIPTAP_MAX_BYTES) {
    return {
      success: false,
      error: "Article content exceeds the 500 KB maximum size.",
    };
  }

  const { maxDepth, count } = measureTreeLimits(rawDoc);
  if (maxDepth > TIPTAP_MAX_DEPTH) {
    return {
      success: false,
      error: `Article content exceeds maximum nesting depth (${TIPTAP_MAX_DEPTH}).`,
    };
  }
  if (count > TIPTAP_MAX_NODES) {
    return {
      success: false,
      error: `Article content exceeds maximum node count (${TIPTAP_MAX_NODES}).`,
    };
  }

  const schema = createTipTapDocSchema(options?.supabaseUrl);
  const parsed = schema.safeParse(rawDoc);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      success: false,
      error: first?.message ?? "Invalid article content structure.",
    };
  }

  return { success: true, data: parsed.data };
}

export function hasPublishableContent(doc: TipTapDocument): boolean {
  function visit(node: { type: string; text?: string; content?: unknown[] }): boolean {
    if (node.type === "image") return true;
    if (node.type === "text" && typeof node.text === "string") {
      if (node.text.trim().length > 0) return true;
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        if (
          child &&
          typeof child === "object" &&
          visit(child as { type: string; text?: string; content?: unknown[] })
        ) {
          return true;
        }
      }
    }
    return false;
  }

  return visit(doc);
}
