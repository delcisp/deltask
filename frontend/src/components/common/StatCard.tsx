import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/cn';

type StatCardProps = {
  label: string;
  value: number | string;
  icon?: ReactNode;
  tone?: 'default' | 'danger' | 'success';
};

export function StatCard({ label, value, icon, tone = 'default' }: StatCardProps) {
  return (
    <Card className="flex items-start justify-between gap-3 p-5">
      <div className="grid gap-1">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span
          className={cn(
            'tabular font-display text-3xl font-bold',
            tone === 'danger' && 'text-danger',
            tone === 'success' && 'text-success',
          )}
        >
          {value}
        </span>
      </div>
      {icon && (
        <span className="rounded-md bg-accent-soft p-2 text-accent [&_svg]:size-5">{icon}</span>
      )}
    </Card>
  );
}
