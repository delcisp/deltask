import type { ChangeSource, TaskHistoryPage } from '@deltask/shared';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState } from '@/components/common/States';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { toQueryString } from '@/features/tasks/api';
import { Pagination } from '@/features/tasks/Pagination';
import { HistoryItem } from '@/features/tasks/TaskHistoryTimeline';
import { api } from '@/lib/apiClient';

const ALL = 'ALL';

export function HistoryPage() {
  return (
    <div className="grid gap-6">
      <PageHeader title="Histórico" description="Tudo o que mudou nas suas tarefas." />
      <Tabs defaultValue="tasks" className="grid gap-4">
        <TabsList className="justify-self-start">
          <TabsTrigger value="tasks">Tarefas</TabsTrigger>
          <TabsTrigger value="agent">Assistente</TabsTrigger>
          <TabsTrigger value="conversations">Conversas</TabsTrigger>
        </TabsList>
        <TabsContent value="tasks">
          <TaskHistoryTab />
        </TabsContent>
        <TabsContent value="agent">
          <EmptyState
            title="O assistente chega na Fase 4"
            description="Aqui vão aparecer as execuções do agente, com cada passo, ferramenta e resultado."
          />
        </TabsContent>
        <TabsContent value="conversations">
          <EmptyState
            title="Ainda não há conversas"
            description="As conversas com o assistente vão ficar guardadas aqui, com busca por título."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TaskHistoryTab() {
  const [source, setSource] = useState<ChangeSource | typeof ALL>(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const params = {
    source: source === ALL ? undefined : source,
    from: from || undefined,
    to: to || undefined,
    page: String(page),
    pageSize: '20',
  };
  const invalidRange = Boolean(from && to && from > to);
  const history = useQuery({
    queryKey: ['history', 'tasks', params],
    queryFn: () => api.get<TaskHistoryPage>(`/history/tasks${toQueryString(params)}`),
    placeholderData: keepPreviousData,
    // Intervalo invertido: não pede ao servidor algo que ele vai recusar.
    enabled: !invalidRange,
  });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="history-source">Origem</Label>
          <Select
            value={source}
            onValueChange={(v) => {
              setSource(v as ChangeSource | typeof ALL);
              setPage(1);
            }}
          >
            <SelectTrigger id="history-source" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas</SelectItem>
              <SelectItem value="USER">Você</SelectItem>
              <SelectItem value="AGENT">Assistente</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="history-from">De</Label>
          <Input
            id="history-from"
            type="date"
            className="w-44"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="history-to">Até</Label>
          <Input
            id="history-to"
            type="date"
            className="w-44"
            value={to}
            aria-invalid={invalidRange}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {invalidRange ? (
        <p role="alert" className="text-sm text-danger">
          A data inicial precisa ser anterior à final.
        </p>
      ) : history.isError ? (
        <ErrorState onRetry={() => void history.refetch()} />
      ) : !history.data ? (
        <Skeleton className="h-64" />
      ) : history.data.items.length === 0 ? (
        <EmptyState
          title="Nada por aqui"
          description="Nenhuma alteração encontrada com esses filtros."
        />
      ) : (
        <>
          <Card className="p-5">
            <ol className="ml-2 grid gap-4 border-l border-border pl-4">
              {history.data.items.map((item) => (
                <HistoryItem key={item.id} entry={item} title={item.taskTitle} />
              ))}
            </ol>
          </Card>
          <Pagination
            page={history.data.page}
            pageSize={history.data.pageSize}
            total={history.data.total}
            onPageChange={setPage}
            noun="alterações"
          />
        </>
      )}
    </div>
  );
}
