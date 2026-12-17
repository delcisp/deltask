import { useEffect, useState } from 'react';
import { DeltaMark } from './Logo';

/** O Δ pulsa enquanto o assistente trabalha. Depois de 10 s, explica a demora dos modelos locais. */
export function AIThinkingIndicator() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 text-sm text-muted-foreground"
    >
      <DeltaMark className="size-6 animate-delta-pulse" />
      <span>
        Deltask AI está pensando…
        {slow && <span className="block text-xs">Modelos locais podem levar até um minuto.</span>}
      </span>
    </div>
  );
}
