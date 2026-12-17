import { Outlet } from 'react-router';
import { DeltaMark, Logo } from '@/components/common/Logo';

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-10" />
          <Outlet />
        </div>
      </main>
      <aside
        aria-hidden
        className="relative hidden overflow-hidden bg-[#171525] lg:flex lg:flex-col lg:items-center lg:justify-center"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(139_92_246/0.28),transparent_55%),radial-gradient(circle_at_80%_80%,rgb(167_139_250/0.16),transparent_50%)]" />
        <DeltaMark className="relative size-40 animate-delta-pulse drop-shadow-[0_0_40px_rgb(139_92_246/0.45)]" />
        <p className="relative mt-10 max-w-sm text-center font-display text-2xl font-medium text-[#F4F3FA]">
          Diga o que precisa. O Deltask organiza, prioriza e executa.
        </p>
        <p className="relative mt-3 text-sm text-[#A09CB8]">
          Gestão de tarefas com um agente que trabalha por você.
        </p>
      </aside>
    </div>
  );
}
