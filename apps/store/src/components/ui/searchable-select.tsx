"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export interface SearchableOption {
  value: string;
  label: string;
  hint?: string;
}

export function SearchableSelect({
  id,
  options,
  value,
  onChange,
  onBlur,
  placeholder = "Buscar…",
  emptyText = "Sin resultados",
  ariaLabel,
  invalid = false,
  describedBy,
  disabled = false,
}: {
  id?: string;
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  emptyText?: string;
  ariaLabel?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = `${id ?? "searchable"}-listbox`;

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options.slice(0, 120);
    return options
      .filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(term))
      .slice(0, 120);
  }, [options, query]);

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const choose = (option: SearchableOption) => {
    onChange(option.value);
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
    onBlur?.();
    inputRef.current?.blur();
  };

  const inputValue = open ? query : (selected?.label ?? "");

  return (
    <div ref={rootRef} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          open && activeIndex >= 0 && filtered[activeIndex]
            ? `${listboxId}-option-${filtered[activeIndex].value}`
            : undefined
        }
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        value={inputValue}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => {
          setOpen(true);
          setQuery("");
          setActiveIndex(-1);
        }}
        onChange={(event) => {
          setOpen(true);
          setQuery(event.target.value);
          setActiveIndex(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setOpen(false);
            setQuery("");
            return;
          }
          if (!open) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => (filtered.length ? (index + 1) % filtered.length : -1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => (filtered.length ? (index <= 0 ? filtered.length - 1 : index - 1) : -1));
          } else if (event.key === "Enter") {
            const option = filtered[activeIndex];
            if (option) {
              event.preventDefault();
              choose(option);
            }
          }
        }}
        onBlur={() => {
          // Si no se elige una opción, se restaura el valor seleccionado.
          window.setTimeout(() => {
            if (!rootRef.current?.contains(document.activeElement)) {
              setOpen(false);
              setQuery("");
              onBlur?.();
            }
          }, 120);
        }}
        className="input pl-9 pr-9"
      />
      <ChevronDown
        className={`pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted transition ${open ? "rotate-180" : ""}`}
      />

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-float"
        >
          {filtered.length === 0 && <p className="px-3 py-3 text-xs text-muted">{emptyText}</p>}
          {filtered.map((option, index) => {
            const active = index === activeIndex;
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                id={`${listboxId}-option-${option.value}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                  active ? "bg-bg" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{option.label}</span>
                  {option.hint && <span className="block truncate text-xs text-muted">{option.hint}</span>}
                </span>
                {isSelected && <Check className="size-4 shrink-0 text-brand" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
