import { DeltaMark } from './Logo';

export function FullPageLoader() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="flex min-h-dvh items-center justify-center"
    >
      <DeltaMark className="size-10 animate-delta-pulse" />
    </div>
  );
}
