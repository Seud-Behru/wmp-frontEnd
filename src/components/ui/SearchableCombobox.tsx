'use client';

import { AlertCircle, Check, ChevronDown, Search, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react';

export interface ComboboxOption {
  id: string;
  label: string;
  secondaryText?: string;
  metaText?: string;
}

interface SearchableComboboxProps {
  id?: string;
  label: string;
  required?: boolean;
  placeholder?: string;
  options: ComboboxOption[];
  value: string;
  selectedLabel?: string;
  loading?: boolean;
  loadingMessage?: string;
  error?: string | null;
  onRetry?: () => void;
  emptyMessage?: string;
  validationError?: string | null;
  disabled?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  searchValue?: string;
  onSearchChange?: (query: string) => void;
  filterLocally?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onBlur?: () => void;
  onChange: (id: string, option?: ComboboxOption) => void;
}

export function SearchableCombobox({
  id,
  label,
  required = false,
  placeholder = 'Search...',
  options,
  value,
  selectedLabel,
  loading = false,
  loadingMessage = 'Loading options...',
  error = null,
  onRetry,
  emptyMessage = 'No matching options found.',
  validationError = null,
  disabled = false,
  allowClear = false,
  clearLabel = 'Clear selection',
  searchValue,
  onSearchChange,
  filterLocally = true,
  inputRef,
  onBlur,
  onChange,
}: SearchableComboboxProps) {
  const generatedId = useId();
  const inputId = id ?? `combobox-${generatedId}`;
  const listboxId = `${inputId}-listbox`;
  const errorId = `${inputId}-error`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const localInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [internalQuery, setInternalQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const query = searchValue !== undefined ? searchValue : internalQuery;

  const setQueryValue = (next: string) => {
    if (searchValue === undefined) {
      setInternalQuery(next);
    }
    onSearchChange?.(next);
  };

  const assignInputRef = (node: HTMLInputElement | null) => {
    localInputRef.current = node;
    if (typeof inputRef === 'function') {
      inputRef(node);
    } else if (inputRef && 'current' in inputRef) {
      (inputRef as { current: HTMLInputElement | null }).current = node;
    }
  };

  const currentOption = useMemo(
    () => (value ? options.find((opt) => opt.id === value) : undefined),
    [options, value]
  );

  const resolvedLabel = currentOption?.label ?? selectedLabel ?? '';

  const filtered = useMemo(() => {
    if (!filterLocally) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.secondaryText ?? '').toLowerCase().includes(q) ||
        (opt.metaText ?? '').toLowerCase().includes(q)
    );
  }, [filterLocally, options, query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open, filtered.length]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQueryValue('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseOption = (opt: ComboboxOption) => {
    setOpen(false);
    setQueryValue('');
    onChange(opt.id, opt);
  };

  const handleClear = () => {
    setQueryValue('');
    onChange('', undefined);
    localInputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setOpen(true);
      return;
    }

    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (filtered.length > 0) setHighlightedIndex(filtered.length - 1);
    } else if (e.key === 'Enter') {
      if (filtered[highlightedIndex]) {
        e.preventDefault();
        chooseOption(filtered[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQueryValue('');
    } else if (e.key === 'Tab') {
      setOpen(false);
      setQueryValue('');
    }
  };

  const displayValue = open ? query : resolvedLabel;
  const inputPlaceholder =
    open && resolvedLabel ? `${resolvedLabel} — type to filter...` : placeholder;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <label htmlFor={inputId} className="block font-label text-label-sm text-on-surface">
        {label} {required && <span className="text-danger">*</span>}
      </label>

      <div className="relative">
        <Search
          className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={assignInputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-invalid={Boolean(validationError)}
          aria-describedby={validationError ? errorId : undefined}
          aria-activedescendant={
            open && filtered[highlightedIndex]
              ? `${listboxId}-${filtered[highlightedIndex].id}`
              : undefined
          }
          disabled={disabled}
          value={displayValue}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
            }
          }}
          onBlur={() => {
            onBlur?.();
          }}
          onChange={(e) => {
            setQueryValue(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={inputPlaceholder}
          className={`w-full h-9 pl-9 ${
            allowClear && value ? 'pr-14' : 'pr-8'
          } rounded border bg-surface text-body-sm text-on-surface disabled:bg-surface-subtle disabled:text-text-muted focus:outline-none focus:ring-2 ${
            validationError
              ? 'border-danger focus:border-danger focus:ring-danger/30'
              : 'border-border-strong focus:border-primary focus:ring-primary/30'
          }`}
        />

        {allowClear && value && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={clearLabel}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClear}
            className="absolute right-7 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={`Toggle ${label} options`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => {
              const next = !prev;
              if (next) localInputRef.current?.focus();
              else setQueryValue('');
              return next;
            });
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-on-surface disabled:opacity-50"
        >
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </button>

        {open && !disabled && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-surface border border-border-strong rounded-md shadow-lg z-40 py-1"
          >
            {loading ? (
              <li role="status" className="px-3 py-2 text-body-sm text-text-secondary">
                {loadingMessage}
              </li>
            ) : error ? (
              <li
                role="alert"
                className="px-3 py-2 text-body-sm text-danger flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{error}</span>
                </span>
                {onRetry && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onRetry();
                    }}
                    className="px-2 py-0.5 rounded border border-border-strong bg-surface text-on-surface font-label text-label-sm shrink-0"
                  >
                    Retry
                  </button>
                )}
              </li>
            ) : filtered.length === 0 ? (
              <li className="px-3 py-2 text-body-sm text-text-secondary">{emptyMessage}</li>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.id === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={opt.id}
                    id={`${listboxId}-${opt.id}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      chooseOption(opt);
                    }}
                    className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 text-body-sm ${
                      isHighlighted ? 'bg-surface-subtle' : ''
                    } ${isSelected ? 'text-primary font-medium' : 'text-on-surface'}`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {(opt.secondaryText || opt.metaText) && (
                        <div className="text-label-sm text-text-secondary truncate">
                          {[opt.secondaryText, opt.metaText].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      {validationError && (
        <p id={errorId} className="text-label-sm text-danger">
          {validationError}
        </p>
      )}
    </div>
  );
}
