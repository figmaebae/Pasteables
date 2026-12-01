"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAccess } from "./AccessProvider";
import { useAuth } from "./AuthProvider";
import ColorPicker from "./ColorPicker";
import { Seg, Swatches } from "./StudioControls";
import { copyPng, copyText, downloadBlob, downloadText } from "@/lib/clipboard";
import { PNG_MAX, PNG_MIN, pngDims, svgToPng } from "@/lib/png";
import { DEFAULTS, packColors, renderTile } from "@/lib/studio";
import type { OutFormat, Studio } from "@/lib/studio";
import { DEFAULT_INK, formatOutput } from "@/lib/transform";
import type { Gallery, Section, Tile } from "@/lib/types";

export interface StickerItem {
  tile: Tile;
  section: Section;
  /** Position within its section. */
  i: number;
}

const PRESETS = [64, 128, 256, 512, 1024, 2048];
const FORMATS: { v: OutFormat; label: string }[] = [
  { v: "svg", label: "SVG" },
  { v: "react", label: "React" },
  { v: "flutter", label: "Flutter" },
  { v: "png", label: "PNG" },
];
const EXT: Record<OutFormat, string> = { svg: "svg", react: "tsx", flutter: "dart", png: "png" };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sticker";

export default function StickerDialog({
  gallery,
  items,
  index,
  initial,
  onIndex,
  onClose,
}: {
  gallery: Gallery;
  items: StickerItem[];
  index: number;
  initial: Studio;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const { user, loading, requestSignIn } = useAuth();
  const { openUpgrade } = useAccess();
  const ref = useRef<HTMLDialogElement>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [st, setSt] = useState<Studio>(initial);
  const [format, setFormat] = useState<OutFormat>("svg");
  const [size, setSize] = useState(512);
  const [sizeText, setSizeText] = useState("512");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const strokeId = useId();
  const eyesId = useId();
  const sizeId = useId();

  const { tile, section, i } = items[index];
  const patch = (p: Partial<Studio>) => setSt((s) => ({ ...s, ...p }));
  const colors = useMemo(() => packColors(gallery), [gallery]);
  const svg = useMemo(() => renderTile(tile, i, section, st, gallery.inkFrom, gallery.id, colors), [tile, i, section, st, gallery.inkFrom, gallery.id, colors]);
  const dims = useMemo(() => pngDims(svg, size), [svg, size]);
  const dirty = st.color !== initial.color || st.style !== initial.style || st.stroke !== initial.stroke || st.ink !== initial.ink || st.eyes !== initial.eyes || (st.custom ?? null) !== (initial.custom ?? null);
  const total = items.length;

  const say = (text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(""), 2600);
  };

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const pickSize = (n: number) => {
    const v = Math.min(PNG_MAX, Math.max(PNG_MIN, Math.round(n)));
    setSize(v);
    setSizeText(String(v));
  };

  const run = async (kind: "copy" | "download") => {
    setBusy(true);
    try {
      if (format === "png") {
        const blob = svgToPng(svg, size);
        if (kind === "download") {
          downloadBlob(`${slug(tile.name)}-${dims.w}x${dims.h}.png`, await blob);
          say(`Downloaded ${dims.w} × ${dims.h} PNG`);
        } else if (await copyPng(blob)) {
          say(`PNG copied, ${dims.w} × ${dims.h} px`);
        } else {
          say("This browser can't copy images. Use Download instead.");
        }
      } else {
        const text = formatOutput(tile.name, svg, format);
        if (kind === "download") {
          downloadText(`${slug(tile.name)}.${EXT[format]}`, text, "text/plain");
          say(`Downloaded ${slug(tile.name)}.${EXT[format]}`);
        } else if (await copyText(text)) {
          say(`${FORMATS.find((f) => f.v === format)?.label} copied`);
        } else {
          say("Copy was blocked by this browser.");
        }
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  // Premium stickers can be tried here, but copying them needs access. Copying anything needs a signed-in account.
  const act = (kind: "copy" | "download") => {
    if (tile.locked) {
      openUpgrade("pack");
      return;
    }
    if (loading) return;
    if (!user) {
      requestSignIn("copy", async () => {
        await run(kind);
        return true;
      });
      return;
    }
    void run(kind);
  };

  const step = (d: number) => onIndex((index + d + total) % total);
  const label = FORMATS.find((f) => f.v === format)!.label;

  return (
    <dialog
      ref={ref}
      className="sd-dialog"
      aria-labelledby="sd-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
      }}
    >
      <div className="sd-head">
        <div>
          <h2 id="sd-title">
            {tile.name}
            {tile.locked && (
              <span className="prem inline" title="Premium">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                  <path d="M3.2 8.1l4.6 3.6L12 5l4.2 6.7 4.6-3.6-1.5 9.4H4.7z" />
                  <rect x="5" y="19" width="14" height="2" rx="1" />
                </svg>
                <span className="sr">Premium</span>
              </span>
            )}
          </h2>
          <p>
            {gallery.title} <span aria-hidden="true">·</span> {index + 1} of {total}
          </p>
        </div>
        <div className="sd-nav">
          <button type="button" aria-label="Previous sticker" onClick={() => step(-1)} disabled={total < 2}>
            ←
          </button>
          <button type="button" aria-label="Next sticker" onClick={() => step(1)} disabled={total < 2}>
            →
          </button>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()}>
            ✕
          </button>
        </div>
      </div>

      <div className="sd-body">
        <div className="sd-pv">
          <div className="sd-stage" dangerouslySetInnerHTML={{ __html: svg }} />
          {format === "png" && (
            <small>
              {dims.w} × {dims.h} px
            </small>
          )}
        </div>

        <div className="sd-ctl">
          <Swatches
            label="Color"
            items={colors.map((c) => ({ v: String(c.v), hex: c.hex, title: c.title, sr: c.hex || c.title !== "Mixed" ? c.title : "Mixed colors" }))}
            value={st.custom ? "custom" : String(st.color)}
            onChange={(v) => patch({ color: parseInt(v, 10), custom: null })}
            extra={
              <>
                <button
                  type="button"
                  className={`ic-sw wheel${st.custom ? " on has" : ""}${picking ? " open" : ""}`}
                  title="Pick any color or type a hex code"
                  aria-label="Pick any color or type a hex code"
                  aria-expanded={picking}
                  style={st.custom ? ({ ["--c" as string]: st.custom } as React.CSSProperties) : undefined}
                  onClick={() => setPicking((o) => !o)}
                />
                {picking && <ColorPicker value={st.custom ?? "#F8D675"} onChange={(hex) => patch({ custom: hex })} onClose={() => setPicking(false)} />}
              </>
            }
          />
          <Seg
            label="Style"
            value={st.style}
            options={[
              { v: "filled", label: "Filled" },
              { v: "outlined", label: "Outlined" },
            ]}
            onChange={(style) => patch({ style })}
          />
          <div className="ctl">
            <label className="ctl-label" htmlFor={strokeId}>
              Stroke
            </label>
            <input id={strokeId} className="range" type="range" min={0.5} max={2} step={0.1} value={st.stroke} onChange={(e) => patch({ stroke: parseFloat(e.target.value) })} />
            <output className="range-val">{st.stroke.toFixed(1)}x</output>
          </div>
          <div className="ctl">
            <label className="ctl-label" htmlFor={eyesId}>
              Eyes
            </label>
            <input id={eyesId} className="range" type="range" min={0.6} max={1.5} step={0.05} value={st.eyes} onChange={(e) => patch({ eyes: parseFloat(e.target.value) })} />
            <output className="range-val">{Math.round(st.eyes * 100) / 100}x</output>
          </div>
          <Swatches label="Ink" small items={gallery.inks.map((k) => ({ v: k.hex, hex: k.hex, title: k.title }))} value={st.ink} onChange={(ink) => patch({ ink })} />
          <button type="button" className="reset" hidden={!dirty} onClick={() => setSt(initial)}>
            Reset
          </button>

          <hr className="sd-rule" />

          <Seg label="Copy as" value={format} options={FORMATS} onChange={setFormat} />
          {format === "png" && (
            <div className="sd-size">
              <label className="ctl-label" htmlFor={sizeId}>
                PNG size
              </label>
              <div className="sd-chips" role="group" aria-label="PNG size presets">
                {PRESETS.map((p) => (
                  <button key={p} type="button" className={size === p ? "on" : ""} aria-pressed={size === p} onClick={() => pickSize(p)}>
                    {p}
                  </button>
                ))}
              </div>
              <div className="sd-custom">
                <input
                  id={sizeId}
                  type="number"
                  inputMode="numeric"
                  min={PNG_MIN}
                  max={PNG_MAX}
                  value={sizeText}
                  onChange={(e) => {
                    setSizeText(e.target.value);
                    const n = parseInt(e.target.value, 10);
                    if (n >= PNG_MIN && n <= PNG_MAX) setSize(n);
                  }}
                  onBlur={() => pickSize(parseInt(sizeText, 10) || size)}
                />
                <span>px on the longest side ({PNG_MIN} to {PNG_MAX})</span>
              </div>
            </div>
          )}

          <div className="sd-acts">
            <button type="button" className="primary" disabled={busy} onClick={() => act("copy")}>
              Copy {label}
            </button>
            <button type="button" disabled={busy} onClick={() => act("download")}>
              Download
            </button>
          </div>
          <p className="sd-note" role="status" aria-live="polite">
            {note}
          </p>
        </div>
      </div>
    </dialog>
  );
}
