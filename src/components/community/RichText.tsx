import type { CSSProperties, ReactNode } from "react";
import {
  parseRichText,
  textColours,
  textSizes,
  type RichNode,
  type TextColour,
} from "@/lib/rich-text";
import { cn } from "@/lib/utils";

const align = { left: "text-left", center: "text-center", right: "text-right" } as const;

/** Drops one line break right inside a block and right after it, so tags on their own lines don't add blank lines. */
function trimBlockText(nodes: RichNode[], edge: "start" | "end"): RichNode[] {
  const index = edge === "start" ? 0 : nodes.length - 1;
  const node = nodes[index];
  if (node?.type !== "text") return nodes;
  const text = edge === "start" ? node.text.replace(/^\r?\n/, "") : node.text.replace(/\r?\n$/, "");
  const copy = [...nodes];
  copy[index] = { type: "text", text };
  return copy;
}

function render(nodes: RichNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === "text") {
      const previous = nodes[index - 1];
      const afterBlock = previous?.type === "tag" && previous.tag in align;
      return afterBlock ? node.text.replace(/^\r?\n/, "") : node.text;
    }
    const children = render(node.children);
    switch (node.tag) {
      case "b":
        return <strong key={index}>{children}</strong>;
      case "i":
        return <em key={index}>{children}</em>;
      case "u":
        return (
          <span key={index} className="underline underline-offset-4">
            {children}
          </span>
        );
      case "color":
        return (
          <span key={index} style={{ color: textColours[node.value as TextColour] }}>
            {children}
          </span>
        );
      case "size": {
        const style: CSSProperties = {
          fontSize: textSizes[Number(node.value) as 1 | 2 | 3],
          lineHeight: 1.5,
        };
        return (
          <span key={index} style={style}>
            {children}
          </span>
        );
      }
      default:
        return (
          <div key={index} className={align[node.tag]}>
            {render(trimBlockText(trimBlockText(node.children, "start"), "end"))}
          </div>
        );
    }
  });
}

export function RichText({ text, className }: { text: string; className?: string }) {
  return <div className={cn("prose-content", className)}>{render(parseRichText(text))}</div>;
}
