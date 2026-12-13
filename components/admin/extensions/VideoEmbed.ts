import { Node, mergeAttributes } from "@tiptap/react";
import { videoEmbedAttrsSchema } from "../../../lib/validations/video";

declare module "@tiptap/react" {
  interface Commands<ReturnType> {
    videoEmbed: {
      setVideoEmbed: (attrs: {
        provider: "youtube" | "vimeo";
        id: string;
      }) => ReturnType;
    };
  }
}

export const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      provider: {
        default: "youtube",
        parseHTML: (element) =>
          element.getAttribute("data-provider") ?? "youtube",
        renderHTML: (attributes) => ({
          "data-provider": attributes.provider,
        }),
      },
      id: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-id") ?? "",
        renderHTML: (attributes) => ({
          "data-id": attributes.id,
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-video-embed]",
        getAttrs: (element) => {
          if (!(element instanceof HTMLElement)) return false;
          const parsed = videoEmbedAttrsSchema.safeParse({
            provider: element.getAttribute("data-provider"),
            id: element.getAttribute("data-id"),
          });
          return parsed.success ? parsed.data : false;
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const provider =
      node.attrs.provider === "vimeo" ? "Vimeo" : "YouTube";
    const id = typeof node.attrs.id === "string" ? node.attrs.id : "";

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-video-embed": "",
        class:
          "my-4 flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700",
      }),
      `[${provider} Embed: ${id}]`,
    ];
  },

  addCommands() {
    return {
      setVideoEmbed:
        (attrs) =>
        ({ commands }) => {
          const parsed = videoEmbedAttrsSchema.safeParse(attrs);
          if (!parsed.success) return false;
          return commands.insertContent({
            type: this.name,
            attrs: parsed.data,
          });
        },
    };
  },
});
