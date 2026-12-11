import { useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Italic,
  Palette,
  PenLine,
  Type,
  Underline,
} from "lucide-react";
import { RichText } from "@/components/community/RichText";
import { textColours, textSizeLabels, type RichTag, type TextColour } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

const toolButton =
  "inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground";

/** A plain textarea with a formatting toolbar that wraps the selected text in tags, plus a preview. */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  minLength,
  maxLength,
  required,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  label: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState<"color" | "size" | null>(null);

  function wrap(tag: RichTag, tagValue?: string) {
    setMenu(null);
    const field = area.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const open = `[${tag}${tagValue ? `=${tagValue}` : ""}]`;
    const close = `[/${tag}]`;
    const selected = value.slice(start, end);
    const next = value.slice(0, start) + open + selected + close + value.slice(end);
    if (maxLength && next.length > maxLength) return;
    onChange(next);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + open.length, start + open.length + selected.length);
    });
  }

  return (
    <div className="mt-2">
      <div
        role="toolbar"
        aria-label="Text formatting"
        className="flex flex-wrap items-center gap-0.5 rounded-t-md border border-b-0 bg-background/60 p-1"
      >
        <button
          type="button"
          className={toolButton}
          title="Bold"
          aria-label="Bold"
          onClick={() => wrap("b")}
          disabled={preview}
        >
          <Bold className="size-4" />
        </button>
        <button
          type="button"
          className={toolButton}
          title="Italic"
          aria-label="Italic"
          onClick={() => wrap("i")}
          disabled={preview}
        >
          <Italic className="size-4" />
        </button>
        <button
          type="button"
          className={toolButton}
          title="Underline"
          aria-label="Underline"
          onClick={() => wrap("u")}
          disabled={preview}
        >
          <Underline className="size-4" />
        </button>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <button
          type="button"
          className={toolButton}
          title="Align left"
          aria-label="Align left"
          onClick={() => wrap("left")}
          disabled={preview}
        >
          <AlignLeft className="size-4" />
        </button>
        <button
          type="button"
          className={toolButton}
          title="Centre"
          aria-label="Centre"
          onClick={() => wrap("center")}
          disabled={preview}
        >
          <AlignCenter className="size-4" />
        </button>
        <button
          type="button"
          className={toolButton}
          title="Align right"
          aria-label="Align right"
          onClick={() => wrap("right")}
          disabled={preview}
        >
          <AlignRight className="size-4" />
        </button>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <div className="relative">
          <button
            type="button"
            className={cn(toolButton, menu === "color" && "bg-secondary text-foreground")}
            title="Text colour"
            aria-label="Text colour"
            aria-expanded={menu === "color"}
            onClick={() => setMenu(menu === "color" ? null : "color")}
            disabled={preview}
          >
            <Palette className="size-4" />
          </button>
          {menu === "color" && (
            <div className="absolute right-0 top-10 z-20 grid w-max grid-cols-4 sm:left-0 sm:right-auto gap-1.5 rounded-md border bg-popover p-2 shadow-lg">
              {(Object.keys(textColours) as TextColour[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={`Colour: ${name}`}
                  className="size-7 rounded-full border border-white/20 transition hover:scale-110"
                  style={{ background: textColours[name] }}
                  onClick={() => wrap("color", name)}
                />
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <button
            type="button"
            className={cn(toolButton, menu === "size" && "bg-secondary text-foreground")}
            title="Text size"
            aria-label="Text size"
            aria-expanded={menu === "size"}
            onClick={() => setMenu(menu === "size" ? null : "size")}
            disabled={preview}
          >
            <Type className="size-4" />
          </button>
          {menu === "size" && (
            <div className="absolute right-0 top-10 z-20 grid w-36 sm:left-0 sm:right-auto gap-0.5 rounded-md border bg-popover p-1 shadow-lg">
              {([1, 2, 3] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  className="rounded px-3 py-1.5 text-left hover:bg-secondary"
                  style={{ fontSize: `${1 + step * 0.08}rem` }}
                  onClick={() => wrap("size", String(step))}
                >
                  {textSizeLabels[step]}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          className={cn(
            "ml-auto inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold normal-case tracking-normal text-muted-foreground transition hover:bg-secondary hover:text-foreground",
            preview && "bg-secondary text-foreground",
          )}
          onClick={() => {
            setMenu(null);
            setPreview(!preview);
          }}
        >
          {preview ? <PenLine className="size-4" /> : <Eye className="size-4" />}
          {preview ? "Edit" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="min-h-80 rounded-b-md border bg-background/40 p-4 normal-case tracking-normal">
          {value.trim() ? (
            <RichText text={value} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
          )}
        </div>
      ) : (
        <textarea
          ref={area}
          aria-label={label}
          className="form-field mt-0 min-h-80 rounded-t-none normal-case tracking-normal"
          minLength={minLength}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
        />
      )}
      <p className="mt-1.5 text-xs normal-case tracking-normal text-muted-foreground">
        Select text and pick a style. Formatting shows as tags like [b]bold[/b] while you write; use
        Preview to see the result.
      </p>
    </div>
  );
}
