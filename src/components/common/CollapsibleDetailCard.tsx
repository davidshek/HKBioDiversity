import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface CollapsibleDetailCardProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  borderClassName?: string;
  bgClassName?: string;
  bodyClassName?: string;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Reusable collapsible card for SpeciesDetailModal.
 * Uses CSS `hidden` when collapsed so mounted sub-panels (e.g. audio players,
 * live queries, and accessible section landmarks) preserve state without refetching.
 */
export function CollapsibleDetailCard({
  title,
  subtitle,
  icon,
  badge,
  isOpen,
  onToggle,
  borderClassName = 'border-[var(--border-subtle)]',
  bgClassName = 'bg-[var(--bg-surface)]',
  bodyClassName = 'space-y-3',
  ariaLabel,
  children,
}: CollapsibleDetailCardProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={`overflow-hidden rounded-xl border shadow-xs ${borderClassName} ${bgClassName}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-muted)]/55"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="min-w-0 flex-1">
            <span className="block font-serif-editorial text-xs font-bold leading-snug text-[var(--text-primary)] sm:text-sm">
              {title}
            </span>
            {subtitle && (
              <span className="mt-0.5 block truncate text-[11px] font-normal text-[var(--text-muted)]">
                {subtitle}
              </span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {badge}
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      <div
        className={
          isOpen
            ? `border-t border-[var(--border-subtle)] p-3.5 sm:p-4 ${bodyClassName}`
            : 'hidden'
        }
      >
        {children}
      </div>
    </section>
  );
}
