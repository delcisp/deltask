import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/States';
import { useAuth } from '@/features/auth/AuthContext';

function greeting(timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
      new Date(),
    ),
  );
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;
  const firstName = user.name.split(' ')[0];
  return (
    <div className="grid gap-8">
      <PageHeader
        title={`${greeting(user.timezone)}, ${firstName}`}
        description="Aqui vai aparecer o resumo das suas tarefas."
      />
      <EmptyState
        title="Seu painel está quase pronto"
        description="Tarefas, Kanban, calendário e os indicadores com dados reais chegam na próxima etapa do projeto."
      />
    </div>
  );
}
