import { TaskPriority, TaskSort, TaskStatus } from '@deltask/shared';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import type { TaskListParams } from './api';
import { PRIORITY_LABEL, STATUS_LABEL } from './labels';

const ALL = 'ALL';

const SORT_LABEL: Record<TaskSort, string> = {
  'dueDate:asc': 'Prazo mais próximo',
  'dueDate:desc': 'Prazo mais distante',
  'priority:desc': 'Maior prioridade',
  'priority:asc': 'Menor prioridade',
  'createdAt:desc': 'Criadas por último',
  'createdAt:asc': 'Criadas primeiro',
  'updatedAt:desc': 'Editadas por último',
  'updatedAt:asc': 'Editadas há mais tempo',
  'position:asc': 'Ordem do Kanban', // usada só pelo Kanban
};

type Props = {
  params: TaskListParams;
  onChange: (patch: Partial<TaskListParams>) => void;
};

/** Barra de filtros. O estado vive na URL, então dá para compartilhar e voltar. */
export function TaskFilters({ params, onChange }: Props) {
  const [search, setSearch] = useState(params.q ?? '');
  // Se a URL mudar por fora (voltar/avançar, link), a caixa acompanha.
  const [syncedQ, setSyncedQ] = useState(params.q);
  if (params.q !== syncedQ) {
    setSyncedQ(params.q);
    setSearch(params.q ?? '');
  }
  const hasFilters = Boolean(params.q || params.status || params.priority || params.overdue);

  // Debounce da busca: só consulta a API depois de 300 ms sem digitar.
  useEffect(() => {
    if (search === (params.q ?? '')) return;
    const timer = setTimeout(() => onChange({ q: search || undefined }), 300);
    return () => clearTimeout(timer);
  }, [search, params.q, onChange]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Buscar tarefas"
          placeholder="Buscar no título ou na descrição"
          className="pl-9"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <Select
        value={params.status ?? ALL}
        onValueChange={(value) => onChange({ status: value === ALL ? undefined : value })}
      >
        <SelectTrigger className="w-auto gap-3 whitespace-nowrap" aria-label="Filtrar por status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos os status</SelectItem>
          <SelectItem value="PENDING,IN_PROGRESS">Abertas</SelectItem>
          {TaskStatus.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={params.priority ?? ALL}
        onValueChange={(value) => onChange({ priority: value === ALL ? undefined : value })}
      >
        <SelectTrigger
          className="w-auto gap-3 whitespace-nowrap"
          aria-label="Filtrar por prioridade"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas as prioridades</SelectItem>
          {TaskPriority.map((p) => (
            <SelectItem key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={params.sort ?? 'dueDate:asc'}
        onValueChange={(value) => onChange({ sort: value })}
      >
        <SelectTrigger className="w-auto gap-3 whitespace-nowrap" aria-label="Ordenar">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TaskSort.filter((s) => s !== 'position:asc').map((s) => (
            <SelectItem key={s} value={s}>
              {SORT_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant={params.overdue ? 'secondary' : 'outline'}
        aria-pressed={Boolean(params.overdue)}
        onClick={() => onChange({ overdue: params.overdue ? undefined : 'true' })}
      >
        Atrasadas
      </Button>
      {hasFilters && (
        <Button
          variant="ghost"
          onClick={() => {
            setSearch('');
            onChange({ q: undefined, status: undefined, priority: undefined, overdue: undefined });
          }}
        >
          <X /> Limpar
        </Button>
      )}
    </div>
  );
}
