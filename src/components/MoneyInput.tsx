"use client";

import React, { useLayoutEffect, useRef } from "react";
import { inputClass } from "@/components/FormFields";
import { cn } from "@/lib/utils";

const MAX_DIGITS = 15;
const format = (n: number) => (n ? n.toLocaleString("id-ID") : "");

/**
 * A Rupiah amount: typed as plain digits and shown with thousand separators (15.000.000).
 * A text box, not a number spinner, so there are no up/down arrows and the mouse wheel can't change it.
 */
export function MoneyInput({
  value,
  onChange,
  id,
  ariaLabel,
}: {
  value: number;
  onChange: (value: number) => void;
  id?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  // Keep the caret after the same digit once separators are added or removed.
  const digitsBeforeCaret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const digits = digitsBeforeCaret.current;
    if (!el || digits === null || document.activeElement !== el) return;
    digitsBeforeCaret.current = null;
    let pos = 0;
    let seen = 0;
    while (pos < el.value.length && seen < digits) {
      if (/\d/.test(el.value[pos])) seen++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
  });

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#6B7280]">Rp</span>
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        placeholder="0"
        value={format(value)}
        onChange={(e) => {
          const raw = e.target.value;
          const caret = e.target.selectionStart ?? raw.length;
          digitsBeforeCaret.current = raw.slice(0, caret).replace(/\D/g, "").length;
          const digits = raw.replace(/\D/g, "").slice(0, MAX_DIGITS);
          onChange(digits ? Number(digits) : 0);
        }}
        className={cn(inputClass, "pl-9 tabular-nums")}
      />
    </div>
  );
}
