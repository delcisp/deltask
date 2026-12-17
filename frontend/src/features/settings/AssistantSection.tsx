import type { AiProviderId, ProviderStatus } from '@deltask/shared';
import { CheckCircle2, CircleAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { ErrorState } from '@/components/common/States';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Label } from '@/components/ui/Field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useProviders, useSaveProvider } from '@/features/assistant/api';
import { PROVIDER_LABEL } from '@/features/assistant/labels';
import { useAuth } from '@/features/auth/AuthContext';

const SERVER_DEFAULT = 'DEFAULT';

/** RF-SET-04: escolha do provedor de IA, status de cada um e uso de hoje. */
export function AssistantSection() {
  const { user } = useAuth();
  const providers = useProviders();
  const save = useSaveProvider();
  const ref = useRef<HTMLElement>(null);
  const { hash } = useLocation();

  // Links de erro do chat apontam para /settings#assistente.
  useEffect(() => {
    if (hash === '#assistente') ref.current?.scrollIntoView({ block: 'start' });
  }, [hash, providers.isSuccess]);

  const defaultProvider = providers.data?.providers.find((p) => p.isDefault);
  const value = user?.aiProvider ?? SERVER_DEFAULT;

  return (
    <section id="assistente" ref={ref} aria-labelledby="assistente-titulo" className="scroll-mt-20">
      <Card>
        <CardHeader>
          <CardTitle id="assistente-titulo">Assistente de IA</CardTitle>
          <CardDescription>
            Todos os provedores têm uso gratuito. O Ollama roda na sua máquina; Gemini e Groq usam o
            nível gratuito de cada serviço.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {providers.isError ? (
            <ErrorState
              message="Não foi possível ver os provedores."
              onRetry={() => void providers.refetch()}
            />
          ) : !providers.data ? (
            <Skeleton className="h-40" />
          ) : (
            <>
              <div className="grid gap-1.5 sm:max-w-sm">
                <Label htmlFor="ai-provider">Provedor preferido</Label>
                <Select
                  value={value}
                  disabled={save.isPending}
                  onValueChange={(v) =>
                    save.mutate(v === SERVER_DEFAULT ? null : (v as AiProviderId))
                  }
                >
                  <SelectTrigger id="ai-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SERVER_DEFAULT}>
                      Padrão do servidor
                      {defaultProvider ? ` (${PROVIDER_LABEL[defaultProvider.id]})` : ''}
                    </SelectItem>
                    {providers.data.providers.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {PROVIDER_LABEL[p.id]}
                        {p.available ? '' : ' · indisponível'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Se o preferido estiver fora do ar, o servidor pode usar o provedor reserva, quando
                  houver um.
                </p>
              </div>

              {providers.data.providers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  Nenhum provedor configurado no servidor. Veja a seção “Configurar a IA (sem
                  custo)” do README.
                </p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2" aria-label="Provedores">
                  {providers.data.providers.map((p) => (
                    <ProviderCard key={p.id} provider={p} active={providers.data.active === p.id} />
                  ))}
                </ul>
              )}

              <p className="text-sm text-muted-foreground">
                Mensagens hoje:{' '}
                <span className="font-medium text-foreground">
                  {providers.data.userMessagesToday.used}
                </span>{' '}
                de {providers.data.userMessagesToday.limit}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function ProviderCard({ provider, active }: { provider: ProviderStatus; active: boolean }) {
  const { quotaToday } = provider;
  return (
    <li className="grid gap-2 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{PROVIDER_LABEL[provider.id]}</span>
        {active && <Badge tone="accent">Em uso</Badge>}
        {provider.isFallback && <Badge>Reserva</Badge>}
        <span className="ml-auto">
          {provider.available ? (
            <Badge tone="success">
              <CheckCircle2 aria-hidden /> Disponível
            </Badge>
          ) : (
            <Badge tone="warning">
              <CircleAlert aria-hidden /> Indisponível
            </Badge>
          )}
        </span>
      </div>
      <p className="truncate font-mono text-xs text-muted-foreground" title={provider.model}>
        {provider.model}
      </p>
      {provider.reason && <p className="text-sm text-warning">{provider.reason}</p>}
      <p className="text-xs text-muted-foreground">
        Chamadas hoje: {quotaToday.used}
        {quotaToday.limit !== null ? ` de ${quotaToday.limit}` : ' (sem limite diário)'}
      </p>
      {provider.privacyNote && (
        <p className="flex gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
          {provider.privacyNote}
        </p>
      )}
    </li>
  );
}
