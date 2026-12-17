import { Bell, CheckCheck, ListTodo, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { AIThinkingIndicator } from '@/components/common/AIThinkingIndicator';
import { DeltaMark, Logo } from '@/components/common/Logo';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState, ErrorState } from '@/components/common/States';
import { PriorityBadge, StatusBadge } from '@/components/common/TaskBadges';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toaster';
import { Tooltip } from '@/components/ui/Tooltip';

const COLORS = [
  'background',
  'surface',
  'surface-raised',
  'border',
  'foreground',
  'muted-foreground',
  'primary',
  'accent',
  'success',
  'warning',
  'danger',
  'info',
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="font-display text-xl font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** Vitrine do Design System (só em desenvolvimento): referência visual para aprovação. */
export function DesignSystemPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-12 px-4 py-10 sm:px-6">
      <PageHeader
        title="Design System"
        description="Focused Night: tokens, componentes e estados do Deltask, nos temas claro e escuro."
        actions={<ThemeToggle />}
      />

      <Section title="Marca">
        <div className="flex flex-wrap items-center gap-8">
          <Logo className="text-2xl" />
          <DeltaMark className="size-12" />
          <div className="rounded-lg border-l-4 border-l-accent bg-surface p-4 shadow-glow">
            <span className="inline-flex items-center gap-2 text-sm">
              <DeltaMark className="size-4" /> Ação executada pela IA
            </span>
          </div>
        </div>
      </Section>

      <Section title="Cores">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {COLORS.map((name) => (
            <div key={name} className="overflow-hidden rounded-md border border-border">
              <div className="h-14" style={{ background: `var(--${name})` }} />
              <div className="bg-surface px-2 py-1.5 font-mono text-xs">--{name}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Tipografia">
        <div className="grid gap-2">
          <p className="font-display text-4xl font-bold">Space Grotesk 4xl · 128</p>
          <p className="font-display text-2xl font-medium">Títulos em Space Grotesk</p>
          <p className="text-base">
            Inter para a interface: legível, neutra e com numerais tabulares 0123456789.
          </p>
          <p className="text-sm text-muted-foreground">Texto secundário em muted-foreground.</p>
          <p className="font-mono text-sm">JetBrains Mono · 01J8ZKX3A9 · requestId</p>
        </div>
      </Section>

      <Section title="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <Plus /> Nova tarefa
          </Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">
            <Trash2 /> Excluir
          </Button>
          <Button loading>Salvando</Button>
          <Button size="sm">Pequeno</Button>
          <Button size="lg">Grande</Button>
          <Tooltip content="Notificações">
            <Button variant="ghost" size="icon" aria-label="Notificações">
              <Bell />
            </Button>
          </Tooltip>
        </div>
      </Section>

      <Section title="Formulários">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título" hint="Obrigatório, até 200 caracteres.">
            <Input placeholder="Estudar Node.js" />
          </Field>
          <Field label="Com erro" error="Informe um título">
            <Input defaultValue="" />
          </Field>
          <Field label="Prioridade">
            <Select defaultValue="MEDIUM">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="LOW">Baixa</SelectItem>
                <SelectItem value="MEDIUM">Média</SelectItem>
                <SelectItem value="HIGH">Alta</SelectItem>
                <SelectItem value="URGENT">Urgente</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Descrição">
            <Textarea placeholder="Detalhes opcionais" />
          </Field>
        </div>
      </Section>

      <Section title="Badges">
        <div className="flex flex-wrap gap-2">
          <PriorityBadge priority="LOW" />
          <PriorityBadge priority="MEDIUM" />
          <PriorityBadge priority="HIGH" />
          <PriorityBadge priority="URGENT" />
          <StatusBadge status="PENDING" />
          <StatusBadge status="IN_PROGRESS" />
          <StatusBadge status="COMPLETED" />
          <StatusBadge status="CANCELLED" />
          <Badge tone="accent">
            <Sparkles /> IA
          </Badge>
        </div>
      </Section>

      <Section title="Cards e indicadores">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total" value={128} icon={<ListTodo />} />
          <StatCard label="Concluídas" value={84} icon={<CheckCheck />} tone="success" />
          <StatCard label="Atrasadas" value={3} tone="danger" />
          <Card>
            <CardHeader>
              <CardTitle>Card</CardTitle>
              <CardDescription>Superfície padrão com borda e sombra leve.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2">
              <Avatar name="Ana Souza" />
              <span className="text-sm">Ana Souza</span>
            </CardContent>
          </Card>
        </div>
        <p className="text-xs text-muted-foreground">
          Valores ilustrativos, exibidos só nesta vitrine.
        </p>
      </Section>

      <Section title="Sobreposições">
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Abrir diálogo</Button>
            </DialogTrigger>
            <DialogContent
              title="Excluir tarefa?"
              description="Esta ação pode ser desfeita em até 30 dias."
            >
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Cancelar</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button variant="destructive">Excluir</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">Menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>Editar</DropdownMenuItem>
              <DropdownMenuItem>Duplicar</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            onClick={() =>
              toast.success('Tarefa criada', { description: 'Estudar Node.js · amanhã' })
            }
          >
            Mostrar toast
          </Button>
        </div>
      </Section>

      <Section title="Abas">
        <Tabs defaultValue="tasks">
          <TabsList>
            <TabsTrigger value="tasks">Tarefas</TabsTrigger>
            <TabsTrigger value="agent">Agente</TabsTrigger>
            <TabsTrigger value="chats">Conversas</TabsTrigger>
          </TabsList>
          <TabsContent value="tasks" className="pt-3 text-sm text-muted-foreground">
            Conteúdo da aba Tarefas.
          </TabsContent>
          <TabsContent value="agent" className="pt-3 text-sm text-muted-foreground">
            Conteúdo da aba Agente.
          </TabsContent>
          <TabsContent value="chats" className="pt-3 text-sm text-muted-foreground">
            Conteúdo da aba Conversas.
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Estados">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid content-start gap-3 rounded-lg border border-border p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
          <EmptyState
            title="Nenhuma tarefa ainda"
            description="Crie a primeira ou peça ao assistente."
            action={<Button size="sm">Criar tarefa</Button>}
          />
          <ErrorState requestId="01J8ZKX3A9" onRetry={() => toast('Tentando de novo…')} />
        </div>
        <Card className="p-5">
          <AIThinkingIndicator />
        </Card>
      </Section>
    </div>
  );
}
