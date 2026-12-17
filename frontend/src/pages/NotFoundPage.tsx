import { Link } from 'react-router';
import { EmptyState } from '@/components/common/States';
import { Button } from '@/components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState
        title="Página não encontrada"
        description="O endereço pode ter mudado ou não existe."
        action={
          <Button asChild variant="outline">
            <Link to="/">Voltar ao início</Link>
          </Button>
        }
      />
    </div>
  );
}
