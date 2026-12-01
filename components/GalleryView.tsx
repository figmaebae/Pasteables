"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import StickerDialog from "./StickerDialog";
import { Seg, Swatches } from "./StudioControls";
import { useAccess } from "./AccessProvider";
import { DEFAULTS, packColors, renderTile } from "@/lib/studio";
import type { Studio } from "@/lib/studio";
import { DEFAULT_INK } from "@/lib/transform";
import type { Gallery, Section, Tile } from "@/lib/types";

const SectionView = memo(function SectionView({
  section,
  st,
  plain,
  onOpen,
  inkFrom,
  packId,
  colors,
}: {
  section: Section;
  st: Studio;
  /** The pack's own starting look, used for premium stickers so customizing never changes them. */
  plain: Studio;
  onOpen: (i: number) => void;
  inkFrom?: string[];
  packId?: string;
  colors?: { v: number; hex: string | null }[];
}) {
  return (
    <section className="gsec">
      <h3>{section.title}</h3>
      <p>{section.desc}</p>
      <div className="gshelf">
        {section.tiles.map((t: Tile, i: number) => (
          <button
            key={t.name + i}
            type="button"
            className={`gtile${t.locked ? " locked" : ""}`}
            aria-label={t.locked ? `${t.name}, premium. Unlock to customize` : `Customize and copy ${t.name}`}
            onClick={() => onOpen(i)}
          >
            <div className="gstage" dangerouslySetInnerHTML={{ __html: renderTile(t, i, section, t.locked ? plain : st, inkFrom, packId, colors) }} />
            {t.locked && (
              <span className="prem" aria-hidden="true" title="Premium">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                  <path d="M3.2 8.1l4.6 3.6L12 5l4.2 6.7 4.6-3.6-1.5 9.4H4.7z" />
                  <rect x="5" y="19" width="14" height="2" rx="1" />
                </svg>
              </span>
            )}
            <div className="gcap">
              <span>{t.name}</span>
            </div>
            <span className="gover" aria-hidden="true">
              {t.locked ? (
                <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
                  <path d="M3.2 8.1l4.6 3.6L12 5l4.2 6.7 4.6-3.6-1.5 9.4H4.7z" />
                  <rect x="5" y="19" width="14" height="2" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                  <circle cx="15" cy="7" r="2" />
                  <circle cx="9" cy="17" r="2" />
                </svg>
              )}
              <span>{t.locked ? "Unlock" : "Customize"}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
});

export default function GalleryView({
  gallery,
  hidden,
  focusTitle,
  onCopied,
}: {
  gallery: Gallery;
  hidden: boolean;
  focusTitle: boolean;
  onCopied: (msg: string) => void;
}) {
  const base: Studio = { ...DEFAULTS, color: gallery.defaultColor ?? -1, eyes: gallery.defaultEyes ?? 1 };
  const colors = useMemo(() => packColors(gallery), [gallery]);
  const [st, setSt] = useState<Studio>(base);
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const strokeId = useId();
  const eyesId = useId();
  const patch = (p: Partial<Studio>) => setSt((s) => ({ ...s, ...p }));
  const { openUpgrade } = useAccess();
  const [openAt, setOpenAt] = useState<number | null>(null);
  // The stickers that can be customized, in reading order (the dialog steps through these). `slot[section][i]` is a sticker's place in
  // that list, or -1 for a premium sticker the visitor cannot customize.
  const { openable, slot } = useMemo(() => {
    const openable: { tile: Tile; section: Section; i: number }[] = [];
    const slot = gallery.sections.map((section) => section.tiles.map((tile, i) => (tile.locked ? -1 : openable.push({ tile, section, i }) - 1)));
    return { openable, slot };
  }, [gallery]);

  useEffect(() => {
    if (hidden) return;
    ref.current?.scrollTo(0, 0);
    if (focusTitle) titleRef.current?.focus({ preventScroll: true });
  }, [hidden, focusTitle]);

  const dirty = st.color !== base.color || st.style !== "filled" || st.stroke !== DEFAULTS.stroke || st.ink !== DEFAULT_INK || st.eyes !== base.eyes;

  return (
    <div
      ref={ref}
      className="gal"
      id={`g-${gallery.id}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`gt-${gallery.id}`}
      hidden={hidden}
    >
      <div className="gin">
        <div className="gh">
          <h2 id={`gt-${gallery.id}`} tabIndex={-1} ref={titleRef}>
            {gallery.title}
          </h2>
          <p>{gallery.subtitle}</p>
        </div>

        <div className="studio">
          {colors.length > 0 && (
            <Swatches
              label="Color"
              items={colors.map((c) => ({ v: String(c.v), hex: c.hex, title: c.title, sr: c.hex || c.title !== "Mixed" ? c.title : "Mixed colors" }))}
              value={String(st.color)}
              onChange={(v) => patch({ color: parseInt(v, 10) })}
            />
          )}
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
            <input
              id={strokeId}
              className="range"
              type="range"
              min={0.5}
              max={2}
              step={0.1}
              value={st.stroke}
              onChange={(e) => patch({ stroke: parseFloat(e.target.value) })}
            />
            <output className="range-val">{st.stroke.toFixed(1)}x</output>
          </div>
          <div className="ctl">
            <label className="ctl-label" htmlFor={eyesId}>
              Eyes
            </label>
            <input
              id={eyesId}
              className="range"
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={st.eyes}
              onChange={(e) => patch({ eyes: parseFloat(e.target.value) })}
            />
            <output className="range-val">{Math.round(st.eyes * 100) / 100}x</output>
          </div>
          <Swatches
            label="Ink"
            small
            items={gallery.inks.map((i) => ({ v: i.hex, hex: i.hex, title: i.title }))}
            value={st.ink}
            onChange={(ink) => patch({ ink })}
          />
          <button type="button" className="reset" hidden={!dirty} onClick={() => setSt(base)}>
            Reset
          </button>
        </div>

        {gallery.sections.map((s, si) => (
          <SectionView key={s.title} section={s} st={st} plain={base} onOpen={(i) => (slot[si][i] < 0 ? openUpgrade("pack") : setOpenAt(slot[si][i]))} inkFrom={gallery.inkFrom} packId={gallery.id} colors={colors} />
        ))}
      </div>
      {openAt !== null && openable[openAt] && (
        <StickerDialog gallery={gallery} items={openable} index={openAt} initial={st} onIndex={setOpenAt} onClose={() => setOpenAt(null)} />
      )}
    </div>
  );
}
