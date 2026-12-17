'use client';

import { Check, ChevronDown, Search, UserCheck } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

export interface UserComboboxOption {
  id: string;
  fullName: string;
  email?: string;
  subtitle?: string;
}

interface UserComboboxProps {
  id?: string;
  label: string;
  placeholder?: string;
  options: UserComboboxOption[];
  selectedUserId?: string;
  currentPersonName?: string;
  loading?: boolean;
  disabled?: boolean;
  emptyMessage?: string;
  helperText?: string;
  onSelectCandidate: (option: UserComboboxOption) => void;
}

export function UserCombobox({
  id,
  label,
  placeholder = 'Search by name or email...',
  options,
  selectedUserId,
  currentPersonName,
  loading = false,
  disabled = false,
  emptyMessage = 'No active eligible users found.',
  helperText,
  onSelectCandidate,
}: UserComboboxProps) {
  const generatedId = useId();
  const inputId = id ?? `combobox-${generatedId}`;
  const listboxId = `${inputId}-listbox`;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.fullName.toLowerCase().includes(q) ||
        (opt.email ?? '').toLowerCase().includes(q) ||
        (opt.subtitle ?? '').toLowerCase().includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const currentOption = useMemo(
    () => (selectedUserId ? options.find((opt) => opt.id === selectedUserId) : undefined),
    [options, selectedUserId]
  );

  const resolvedCurrentLabel = currentPersonName || currentOption?.fullName;

  const chooseOption = (opt: UserComboboxOption) => {
    setOpen(false);
    setQuery('');
    if (opt.id !== selectedUserId) {
      onSelectCandidate(opt);
    }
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
    } else if (e.key === 'Enter') {
      if (filtered[highlightedIndex]) {
        e.preventDefault();
        chooseOption(filtered[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputId} className="font-label text-label-sm text-on-surface">
          {label}
        </label>
        <span className="inline-flex items-center gap-1 font-label text-label-sm text-text-secondary">
          <UserCheck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          Current:{' '}
          <strong className="text-on-surface font-medium">
            {resolvedCurrentLabel || 'Unassigned'}
          </strong>
        </span>
      </div>

      <div className="relative">
        <Search
          className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && filtered[highlightedIndex] ? `${listboxId}-${filtered[highlightedIndex].id}` : undefined
          }
          disabled={disabled}
          value={query}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={resolvedCurrentLabel ? `${placeholder} (currently ${resolvedCurrentLabel})` : placeholder}
          className="w-full h-9 pl-9 pr-8 rounded border border-border-strong bg-surface text-body-sm text-on-surface disabled:bg-surface-subtle disabled:text-text-muted"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={`Toggle ${label} options`}
          onClick={() => {
            if (!disabled) setOpen((prev) => !prev);
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-on-surface disabled:opacity-50"
        >
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </button>

        {open && !disabled && (
          <ul
            id={listboxId}
            role="listbox"
            className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-surface border border-border-strong rounded-md shadow-lg z-30 py-1"
          >
            {loading ? (
              <li className="px-3 py-2 text-body-sm text-text-secondary">Loading eligible people...</li>
            ) : filtered.length === 0 ? (
              <li className="px-3 py-2 text-body-sm text-text-secondary">{emptyMessage}</li>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.id === selectedUserId;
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
                      <div className="truncate">{opt.fullName}</div>
                      {(opt.email || opt.subtitle) && (
                        <div className="text-label-sm text-text-secondary truncate">
                          {[opt.subtitle, opt.email].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 font-label text-label-sm text-primary shrink-0">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Current
                      </span>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        )}
      </div>

      {helperText && <p className="font-body text-label-sm text-text-secondary">{helperText}</p>}
    </div>
  );
}
