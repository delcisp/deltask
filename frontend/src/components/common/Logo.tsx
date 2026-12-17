import { cn } from '@/lib/cn';

/** O Δ (delta, a mudança) é a assinatura da marca. */
export function DeltaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <defs>
        <linearGradient id="delta-gradient" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <path
        d="M16 5 L27 26 H5 Z"
        fill="none"
        stroke="url(#delta-gradient)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight',
        className,
      )}
    >
      <DeltaMark />
      Deltask
    </span>
  );
}
