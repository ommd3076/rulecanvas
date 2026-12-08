import type { ReactNode } from 'react';
import { RollingNumber } from '@/components/panelui/rolling-number';
import { cn } from '@/lib/utils';

export interface MetricStripItem {
  label: string;
  value: number;
  suffix?: string;
  meta?: ReactNode;
  accent?: 'neutral' | 'success' | 'warning' | 'destructive';
}

const ACCENT_DOT: Record<NonNullable<MetricStripItem['accent']>, string> = {
  neutral: 'bg-muted-foreground/60',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
};

/**
 * Single hairline-divided metric bar (`dxe-subtractive-design` / `distill`):
 * eliminates repetitive boxed KPI cards while keeping tabular numbers aligned.
 */
export function MetricStrip({
  items,
  className,
}: {
  items: MetricStripItem[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-4 lg:divide-x lg:divide-y-0',
        className
      )}
    >
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={cn(
            'flex flex-col justify-between gap-1.5 px-4 py-3.5',
            idx % 2 === 1 && 'border-l border-border lg:border-l-0'
          )}
        >
          <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {item.accent && (
              <span
                aria-hidden="true"
                className={cn('size-1.5 shrink-0 rounded-full', ACCENT_DOT[item.accent])}
              />
            )}
            <span className="truncate">{item.label}</span>
          </dt>
          <dd className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              <RollingNumber value={item.value} />
              {item.suffix}
            </span>
            {item.meta && (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {item.meta}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
