/**
 * Simple, safe formatting for blog stories, written as tags in plain text:
 * [b]bold[/b] [i]italic[/i] [u]underline[/u]
 * [left]…[/left] [center]…[/center] [right]…[/right]
 * [color=gold]…[/color] (named colours only) [size=1..3]…[/size] (small steps only)
 * The text is parsed into a tree and rendered by React, never as HTML.
 */

export const textColours = {
  gold: "#e8c36a",
  crystal: "#5fd4e8",
  rose: "#f07a9a",
  violet: "#b48cff",
  emerald: "#5fd79a",
  ember: "#ff9a4d",
  sky: "#7fb2ff",
  silver: "#c3cad6",
} as const;
export type TextColour = keyof typeof textColours;

/** Size steps: a little, a bit more, the most allowed. */
export const textSizes = { 1: "1.125em", 2: "1.25em", 3: "1.5em" } as const;
export const textSizeLabels = { 1: "Large", 2: "Larger", 3: "Largest" } as const;

export type RichTag = "b" | "i" | "u" | "left" | "center" | "right" | "color" | "size";
export const blockTags: RichTag[] = ["left", "center", "right"];

export type RichNode =
  | { type: "text"; text: string }
  | { type: "tag"; tag: RichTag; value?: string; children: RichNode[] };

const tagPattern = /\[(\/?)(b|i|u|left|center|right|color|size)(?:=([a-z0-9]{1,12}))?\]/gi;

function validValue(tag: RichTag, value: string | undefined) {
  if (tag === "color") return !!value && value in textColours;
  if (tag === "size") return value === "1" || value === "2" || value === "3";
  return value === undefined;
}

export function parseRichText(source: string): RichNode[] {
  const root: { children: RichNode[] } = { children: [] };
  const stack: { tag: RichTag | null; node: { children: RichNode[] } }[] = [
    { tag: null, node: root },
  ];
  const pushText = (text: string) => {
    if (!text) return;
    const list = stack[stack.length - 1]!.node.children;
    const last = list[list.length - 1];
    if (last?.type === "text") last.text += text;
    else list.push({ type: "text", text });
  };
  let at = 0;
  for (const match of source.matchAll(tagPattern)) {
    const index = match.index ?? 0;
    pushText(source.slice(at, index));
    at = index + match[0].length;
    const closing = match[1] === "/";
    const tag = match[2]!.toLowerCase() as RichTag;
    const value = match[3]?.toLowerCase();
    if (closing) {
      let depth = -1;
      for (let i = stack.length - 1; i > 0; i--)
        if (stack[i]!.tag === tag) {
          depth = i;
          break;
        }
      if (depth <= 0 || value !== undefined) pushText(match[0]);
      else stack.length = depth;
      continue;
    }
    if (!validValue(tag, value)) {
      pushText(match[0]);
      continue;
    }
    const node: RichNode = { type: "tag", tag, children: [] };
    if (value !== undefined) node.value = value;
    stack[stack.length - 1]!.node.children.push(node);
    stack.push({ tag, node });
  }
  pushText(source.slice(at));
  return root.children;
}

/** The text without formatting tags, for word counts, search and previews. */
export function stripRichText(source: string) {
  const walk = (nodes: RichNode[]): string =>
    nodes.map((node) => (node.type === "text" ? node.text : walk(node.children))).join("");
  return walk(parseRichText(source));
}
