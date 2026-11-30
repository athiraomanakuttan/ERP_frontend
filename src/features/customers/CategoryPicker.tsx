import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Tags, X } from 'lucide-react';
import { ServiceCategory } from './categoryService';
import { ErrorText } from '@/components/atoms/ErrorText';
import { Label } from '@/components/atoms/Label';

interface CategoryPickerProps {
  categories: ServiceCategory[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
}

export function CategoryPicker({ categories, value, onChange, error, required }: CategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selected = categories.find((category) => category._id === value);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((category) => category.name.toLowerCase().includes(q));
  }, [categories, search]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <Label required={required}>Category</Label>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`mt-1 flex w-full items-center justify-between rounded-lg border bg-surface px-3 py-2 text-left text-sm outline-none transition ${error ? 'border-red-500' : 'border-line focus:border-primary-500'}`}
      >
        <span className={`truncate ${selected ? 'text-heading' : 'text-faint'}`}>{selected?.name || 'Search or select category'}</span>
        <div className="flex items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              onClick={(event) => { event.stopPropagation(); onChange(''); setSearch(''); }}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.stopPropagation(); onChange(''); setSearch(''); } }}
              className="rounded-md p-1 text-faint hover:bg-muted hover:text-heading"
              aria-label="Clear category"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-faint" />
        </div>
      </button>
      <ErrorText>{error}</ErrorText>

      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-[260px] overflow-hidden rounded-xl border border-line bg-surface shadow-floating">
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-faint" />
              <input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search category..."
                className="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm text-heading outline-none focus:border-primary-500"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5">
            {filtered.map((category) => (
              <button
                type="button"
                key={category._id}
                onClick={() => { onChange(category._id); setOpen(false); setSearch(''); }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-muted ${value === category._id ? 'bg-primary-50 text-primary-700 dark:bg-primary-950/30 dark:text-primary-300' : 'text-heading'}`}
              >
                <Tags className="h-3.5 w-3.5 shrink-0 text-primary-500" />
                <span className="flex-1 truncate">{category.name}</span>
                {value === category._id && <Check className="h-4 w-4" />}
              </button>
            ))}
            {!filtered.length && <p className="px-3 py-6 text-center text-sm text-subtle">No category matches “{search}”.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
