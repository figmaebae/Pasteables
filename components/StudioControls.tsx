"use client";

import { useId } from "react";

export function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="ctl">
      <span className="ctl-label" id={id}>
        {label}
      </span>
      <div className="seg" role="radiogroup" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            className={value === o.v ? "on" : ""}
            onClick={() => onChange(o.v)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Swatches({
  label,
  small,
  items,
  value,
  onChange,
  extra,
}: {
  label: string;
  small?: boolean;
  /** Rendered after the swatches, inside the same row. */
  extra?: React.ReactNode;
  items: { v: string; hex: string | null; title: string; sr?: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="ctl">
      <span className="ctl-label" id={id}>
        {label}
      </span>
      <div className="sws" role="radiogroup" aria-labelledby={id}>
        {items.map((it) => (
          <button
            key={it.v}
            type="button"
            role="radio"
            aria-checked={value === it.v}
            className={`sw${small ? " small" : ""}${it.hex ? "" : " mixed"}${value === it.v ? " on" : ""}`}
            style={it.hex ? { background: it.hex } : undefined}
            title={it.title}
            onClick={() => onChange(it.v)}
          >
            <span className="srOnly2">{it.sr ?? it.title}</span>
          </button>
        ))}
        {extra}
      </div>
    </div>
  );
}
