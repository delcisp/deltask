import { cn } from '@/lib/cn';

/** Avatar com iniciais (o Deltask não guarda fotos). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-8 items-center justify-center rounded-full bg-accent-soft font-display text-xs font-bold text-accent',
        className,
      )}
    >
      {initials || '?'}
    </span>
  );
}
