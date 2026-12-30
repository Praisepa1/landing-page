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

const headingLevelSchema = z
  .number({ error: "Headings must use level H2, H3, or H4." })
  .int("Headings must use level H2, H3, or H4.")
  .refine((n): n is 2 | 3 | 4 => n === 2 || n === 3 || n === 4, {
    message: "Headings must use level H2, H3, or H4.",
  });

const headingNodeSchema = z.object({
  type: z.literal("heading"),
  attrs: z.object({
    level: headingLevelSchema,
  }),
  content: z.array(tiptapInlineNodeSchema).optional(),
});

const codeBlockNodeSchema = z.object({
  type: z.literal("codeBlock"),
  attrs: z
    .object({
      language: z.string().max(40).nullable().optional(),
    })
    .nullable()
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

const orderedListAttrsSchema = z
  .object({
    start: z.number().int().min(1).nullable().optional(),
  })
  .nullable()
  .optional();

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

export type TipTapBlockquoteChild = TipTapBlockNode;

export type TipTapBlockNode =
  | { type: "paragraph"; content?: TipTapInlineNode[] }
  | { type: "heading"; attrs: { level: 2 | 3 | 4 }; content?: TipTapInlineNode[] }
  | { type: "bulletList"; content: TipTapListItemNode[] }
  | {
      type: "orderedList";
      attrs?: { start?: number | null };
      content: TipTapListItemNode[];
    }
  | { type: "blockquote"; content: TipTapBlockNode[] }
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
  content: TipTapBlockNode[];
};

export interface TipTapDocument {
  type: "doc";
  content: TipTapBlockNode[];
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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

type NodeParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function validateListItemNode(
  rawNode: unknown,
  imageNodeSchema: ReturnType<typeof createImageNodeSchema>,
): NodeParseResult<TipTapListItemNode> {
  if (!isPlainRecord(rawNode) || rawNode.type !== "listItem") {
    return {
      ok: false,
      error: "Lists may only contain listItem nodes.",
    };
  }
  if (!Array.isArray(rawNode.content) || rawNode.content.length === 0) {
    return {
      ok: false,
      error: "List items must contain at least one content block.",
    };
  }

  const cleanChildren: TipTapBlockNode[] = [];
  for (const child of rawNode.content) {
    const parsedChild = validateBlockNode(child, imageNodeSchema);
    if (!parsedChild.ok) return parsedChild;
    cleanChildren.push(parsedChild.value);
  }

  return {
    ok: true,
    value: {
      type: "listItem",
      content: cleanChildren,
    },
  };
}

function validateBlockNode(
  rawNode: unknown,
  imageNodeSchema: ReturnType<typeof createImageNodeSchema>,
): NodeParseResult<TipTapBlockNode> {
  if (!isPlainRecord(rawNode)) {
    return {
      ok: false,
      error: "Invalid article content structure.",
    };
  }

  const nodeType = rawNode.type;
  if (typeof nodeType !== "string" || nodeType.length === 0) {
    return {
      ok: false,
      error: "Article content node is missing a valid type.",
    };
  }

  switch (nodeType) {
    case "paragraph": {
      const parsed = paragraphNodeSchema.safeParse(rawNode);
      if (!parsed.success) {
        return {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid paragraph content.",
        };
      }
      return { ok: true, value: parsed.data };
    }
    case "heading": {
      const parsed = headingNodeSchema.safeParse(rawNode);
      if (!parsed.success) {
        return {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            "Headings must use level H2, H3, or H4.",
        };
      }
      return { ok: true, value: parsed.data };
    }
    case "codeBlock": {
      const parsed = codeBlockNodeSchema.safeParse(rawNode);
      if (!parsed.success) {
        return {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid code block content.",
        };
      }
      return {
        ok: true,
        value: {
          type: "codeBlock",
          ...(parsed.data.attrs ? { attrs: parsed.data.attrs } : {}),
          ...(parsed.data.content ? { content: parsed.data.content } : {}),
        },
      };
    }
    case "image": {
      const parsed = imageNodeSchema.safeParse(rawNode);
      if (!parsed.success) {
        return {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid image node.",
        };
      }
      return { ok: true, value: parsed.data };
    }
    case "videoEmbed": {
      const parsed = videoEmbedNodeSchema.safeParse(rawNode);
      if (!parsed.success) {
        return {
          ok: false,
          error:
            parsed.error.issues[0]?.message ?? "Invalid video embed node.",
        };
      }
      return { ok: true, value: parsed.data };
    }
    case "bulletList": {
      if (!Array.isArray(rawNode.content) || rawNode.content.length === 0) {
        return {
          ok: false,
          error: "Bullet lists must contain at least one item.",
        };
      }
      const items: TipTapListItemNode[] = [];
      for (const child of rawNode.content) {
        const parsedItem = validateListItemNode(child, imageNodeSchema);
        if (!parsedItem.ok) return parsedItem;
        items.push(parsedItem.value);
      }
      return {
        ok: true,
        value: {
          type: "bulletList",
          content: items,
        },
      };
    }
    case "orderedList": {
      const attrsParsed = orderedListAttrsSchema.safeParse(rawNode.attrs);
      if (!attrsParsed.success) {
        return {
          ok: false,
          error:
            attrsParsed.error.issues[0]?.message ??
            "Invalid ordered list attributes.",
        };
      }
      if (!Array.isArray(rawNode.content) || rawNode.content.length === 0) {
        return {
          ok: false,
          error: "Ordered lists must contain at least one item.",
        };
      }
      const items: TipTapListItemNode[] = [];
      for (const child of rawNode.content) {
        const parsedItem = validateListItemNode(child, imageNodeSchema);
        if (!parsedItem.ok) return parsedItem;
        items.push(parsedItem.value);
      }
      return {
        ok: true,
        value: {
          type: "orderedList",
          ...(attrsParsed.data ? { attrs: attrsParsed.data } : {}),
          content: items,
        },
      };
    }
    case "blockquote": {
      if (!Array.isArray(rawNode.content) || rawNode.content.length === 0) {
        return {
          ok: false,
          error: "Blockquotes must contain at least one content block.",
        };
      }
      const children: TipTapBlockNode[] = [];
      for (const child of rawNode.content) {
        const parsedChild = validateBlockNode(child, imageNodeSchema);
        if (!parsedChild.ok) return parsedChild;
        children.push(parsedChild.value);
      }
      return {
        ok: true,
        value: {
          type: "blockquote",
          content: children,
        },
      };
    }
    default:
      return {
        ok: false,
        error: `Unsupported content node "${nodeType}" in article body.`,
      };
  }
}

export function validateTipTapContent(
  rawDoc: unknown,
  options?: { supabaseUrl?: string },
): TipTapValidationResult {
  if (!isPlainRecord(rawDoc)) {
    return { success: false, error: "Article content must be a JSON object." };
  }

  if (rawDoc.type !== "doc" || !Array.isArray(rawDoc.content)) {
    return {
      success: false,
      error: "Article content must be a valid TipTap document.",
    };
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

  const imageNodeSchema = createImageNodeSchema(options?.supabaseUrl);
  const cleanContent: TipTapBlockNode[] = [];
  for (const child of rawDoc.content) {
    const parsedChild = validateBlockNode(child, imageNodeSchema);
    if (!parsedChild.ok) {
      return { success: false, error: parsedChild.error };
    }
    cleanContent.push(parsedChild.value);
  }

  return {
    success: true,
    data: {
      type: "doc",
      content: cleanContent,
    },
  };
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
