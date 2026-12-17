import { RunStatus } from '@deltask/shared';
import { ChevronRight, MessagesSquare, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, ErrorState } from '@/components/common/States';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Label } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/features/auth/AuthContext';
import { Pagination } from '@/features/tasks/Pagination';
import { ActivityTrace } from './ActivityTrace';
import { useConversations, useRun, useRuns } from './api';
import { PROVIDER_LABEL, RUN_STATUS_LABEL, RUN_STATUS_TONE, formatDateTime } from './labels';

const ALL = 'ALL';
const DEFAULT_TZ = 'America/Sao_Paulo';

/** Aba "Assistente" do histórico: execuções do agente, com o trace de cada uma. */
export function AgentRunsTab() {
  const { user } = useAuth();
  const timeZone = user?.timezone ?? DEFAULT_TZ;
  const [status, setStatus] = useState<RunStatus | typeof ALL>(ALL);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const invalidRange = Boolean(from && to && from > to);
  const runs = useRuns(
    {
      status: status === ALL ? undefined : status,
      from: from || undefined,
      to: to || undefined,
      page,
    },
    !invalidRange,
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="runs-status">Status</Label>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as RunStatus | typeof ALL);
              setPage(1);
            }}
          >
            <SelectTrigger id="runs-status" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {RunStatus.map((s) => (
                <SelectItem key={s} value={s}>
                  {RUN_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DateFilter
          id="runs-from"
          label="De"
          value={from}
          onChange={(v) => (setFrom(v), setPage(1))}
        />
        <DateFilter
          id="runs-to"
          label="Até"
          value={to}
          invalid={invalidRange}
          onChange={(v) => (setTo(v), setPage(1))}
        />
      </div>

      {invalidRange ? (
        <p role="alert" className="text-sm text-danger">
          A data inicial precisa ser anterior à final.
        </p>
      ) : runs.isError ? (
        <ErrorState onRetry={() => void runs.refetch()} />
      ) : !runs.data ? (
        <Skeleton className="h-64" />
      ) : runs.data.items.length === 0 ? (
        <EmptyState
          title="Nenhuma execução"
          description="Cada mensagem enviada ao assistente vira uma execução, com os passos que ele seguiu."
        />
      ) : (
        <>
          <Card className="divide-y divide-border overflow-hidden p-0">
            <ul aria-label="Execuções do assistente">
              {runs.data.items.map((run) => (
                <li key={run.id}>
                  <button
                    type="button"
                    onClick={() => setOpenRun(run.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted"
                  >
                    <div className="grid min-w-0 flex-1 gap-1">
                      <span className="truncate text-sm font-medium">
                        {run.firstUserMessage ?? 'Confirmação de ação'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(run.startedAt, timeZone)} · {PROVIDER_LABEL[run.provider]} ·{' '}
                        {run.llmCalls} {run.llmCalls === 1 ? 'chamada' : 'chamadas'}
                      </span>
                    </div>
                    <Badge tone={RUN_STATUS_TONE[run.status]}>{RUN_STATUS_LABEL[run.status]}</Badge>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Pagination
            page={runs.data.page}
            pageSize={runs.data.pageSize}
            total={runs.data.total}
            onPageChange={setPage}
            noun="execuções"
          />
        </>
      )}

      <RunDialog runId={openRun} timeZone={timeZone} onClose={() => setOpenRun(null)} />
    </div>
  );
}

function RunDialog({
  runId,
  timeZone,
  onClose,
}: {
  runId: string | null;
  timeZone: string;
  onClose(): void;
}) {
  const run = useRun(runId);
  const data = run.data;
  return (
    <Dialog open={runId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Passos do assistente"
        description={data ? (data.run.firstUserMessage ?? 'Confirmação de ação') : undefined}
        className="max-h-[85dvh] max-w-xl overflow-y-auto"
      >
        {run.isError ? (
          <ErrorState onRetry={() => void run.refetch()} />
        ) : !data ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="grid gap-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <dt>Status</dt>
              <dd>
                <Badge tone={RUN_STATUS_TONE[data.run.status]}>
                  {RUN_STATUS_LABEL[data.run.status]}
                </Badge>
              </dd>
              <dt>Provedor</dt>
              <dd className="truncate">
                {PROVIDER_LABEL[data.run.provider]} · {data.run.model}
              </dd>
              <dt>Início</dt>
              <dd>{formatDateTime(data.run.startedAt, timeZone)}</dd>
              <dt>Tokens</dt>
              <dd>
                {data.run.inputTokens} entrada · {data.run.outputTokens} saída
              </dd>
            </dl>
            <ActivityTrace steps={data.steps} timeZone={timeZone} />
            {data.run.conversationId && (
              <Link
                to={`/assistant/${data.run.conversationId}`}
                className="justify-self-start text-sm text-accent underline"
              >
                Abrir a conversa
              </Link>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Aba "Conversas" do histórico: busca por título e link para continuar a conversa. */
export function ConversationsTab() {
  const { user } = useAuth();
  const timeZone = user?.timezone ?? DEFAULT_TZ;
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const conversations = useConversations(q.trim(), page);

  return (
    <div className="grid gap-4">
      <div className="relative sm:max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Buscar conversas"
          placeholder="Buscar pelo título"
          className="pl-9"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {conversations.isError ? (
        <ErrorState onRetry={() => void conversations.refetch()} />
      ) : !conversations.data ? (
        <Skeleton className="h-48" />
      ) : conversations.data.items.length === 0 ? (
        <EmptyState
          title={q ? 'Nenhuma conversa encontrada' : 'Ainda não há conversas'}
          description={
            q ? 'Tente outro termo.' : 'As conversas com o assistente ficam guardadas aqui.'
          }
        />
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <ul className="divide-y divide-border" aria-label="Conversas">
              {conversations.data.items.map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/assistant/${c.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted"
                  >
                    <MessagesSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(c.updatedAt, timeZone)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Pagination
            page={conversations.data.page}
            pageSize={conversations.data.pageSize}
            total={conversations.data.total}
            onPageChange={setPage}
            noun="conversas"
          />
        </>
      )}
    </div>
  );
}

function DateFilter({
  id,
  label,
  value,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  invalid?: boolean;
  onChange(value: string): void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        className="w-44"
        value={value}
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
