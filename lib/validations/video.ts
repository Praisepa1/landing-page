import { z } from "zod";
import { hasControlCharsOrBackslash } from "./urls.ts";

export const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
export const VIMEO_ID_REGEX = /^[0-9]{6,12}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

const VIMEO_HOSTS = new Set(["vimeo.com", "player.vimeo.com"]);

export interface ParsedVideoEmbed {
  provider: "youtube" | "vimeo";
  id: string;
}

export const videoEmbedAttrsSchema = z
  .object({
    provider: z.enum(["youtube", "vimeo"]),
    id: z.string(),
  })
  .superRefine((attrs, ctx) => {
    const isValid =
      attrs.provider === "youtube"
        ? YOUTUBE_ID_REGEX.test(attrs.id)
        : VIMEO_ID_REGEX.test(attrs.id);
    if (!isValid) {
      ctx.addIssue({
        code: "custom",
        message: "Invalid video embed provider or ID.",
      });
    }
  });

export function parseVideoUrl(rawUrl: string): ParsedVideoEmbed | null {
  if (typeof rawUrl !== "string" || hasControlCharsOrBackslash(rawUrl)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (YOUTUBE_HOSTS.has(host)) {
    if (host === "youtu.be") {
      if (segments.length !== 1) return null;
      const id = segments[0];
      return YOUTUBE_ID_REGEX.test(id) ? { provider: "youtube", id } : null;
    }

    if (parsed.pathname === "/watch") {
      const id = parsed.searchParams.get("v") ?? "";
      return YOUTUBE_ID_REGEX.test(id) ? { provider: "youtube", id } : null;
    }

    if (
      segments.length === 2 &&
      (segments[0] === "embed" ||
        segments[0] === "shorts" ||
        segments[0] === "live")
    ) {
      const id = segments[1];
      return YOUTUBE_ID_REGEX.test(id) ? { provider: "youtube", id } : null;
    }

    return null;
  }

  if (VIMEO_HOSTS.has(host)) {
    if (host === "player.vimeo.com") {
      if (segments.length === 2 && segments[0] === "video") {
        const id = segments[1];
        return VIMEO_ID_REGEX.test(id) ? { provider: "vimeo", id } : null;
      }
      return null;
    }

    if (segments.length === 1) {
      const id = segments[0];
      return VIMEO_ID_REGEX.test(id) ? { provider: "vimeo", id } : null;
    }

    if (segments.length === 2 && segments[0] === "video") {
      const id = segments[1];
      return VIMEO_ID_REGEX.test(id) ? { provider: "vimeo", id } : null;
    }

    return null;
  }

  return null;
}

export function getVideoEmbedIframeSrc(embed: ParsedVideoEmbed): string {
  if (embed.provider === "youtube") {
    return `https://www.youtube-nocookie.com/embed/${embed.id}`;
  }
  return `https://player.vimeo.com/video/${embed.id}`;
}
