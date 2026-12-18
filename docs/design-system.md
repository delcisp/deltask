# Deltask: Design System

> Fase 1. Status: **proposta, aguardando aprovação** (será implementado na Fase 2). Responsável: Frontend Engineer & UI/UX Designer.

## 1. Conceito visual: "Focused Night"

O nome Deltask vem de **Δ (delta), a mudança**. A identidade gira em torno de _progresso visível_: superfícies escuras e calmas, um violeta luminoso reservado para ação e foco, e o próprio Δ como assinatura gráfica (logo, indicador de IA, marcador de progresso).

- **Personalidade:** precisa, calma, inteligente. Nada de gradientes exagerados ou glassmorphism em toda parte.
- **Assinaturas da marca:**
  1. Um **glow violeta sutil** (box-shadow de 1 px + blur) marca o elemento em foco e as ações da IA.
  2. Ações executadas pelo agente aparecem com uma **borda esquerda em gradiente** (violeta → lilás) e o ícone Δ, para que o usuário sempre saiba o que a IA fez.
  3. Numerais tabulares e grandes no dashboard, com tipografia display.
- **Densidade:** confortável no desktop e compacta no Kanban. Cards com respiro de 16 px.

## 2. Tokens

Os tokens são definidos em `frontend/src/styles/globals.css` com o `@theme` do Tailwind v4 e variáveis CSS para os dois temas. Os nomes seguem a convenção do shadcn/ui (`--background`, `--primary`...), para os componentes funcionarem sem adaptação.

### 2.1 Cores (paleta do briefing, refinada para contraste AA)

| Token                  | Dark      | Light              | Uso                       | Contraste verificado           |
| ---------------------- | --------- | ------------------ | ------------------------- | ------------------------------ |
| `--background`         | `#171525` | `#F8FAFC`          | Fundo da aplicação        |                                |
| `--surface` (card)     | `#242238` | `#FFFFFF`          | Cards, painéis            |                                |
| `--surface-raised`     | `#2E2B47` | `#FFFFFF` + sombra | Modais, popovers          |                                |
| `--border`             | `#35324F` | `#E4E2EE`          | Divisores                 |                                |
| `--foreground`         | `#F4F3FA` | `#1A1830`          | Texto principal           | 16,3:1 no dark                 |
| `--muted-foreground`   | `#A09CB8` | `#64607A`          | Texto secundário          | 5,8:1 / 6,0:1 ✅               |
| `--primary`            | `#8B5CF6` | `#7C3AED`          | Ações primárias, foco     | ver nota                       |
| `--primary-foreground` | `#FFFFFF` | `#FFFFFF`          | Texto em botão primário   |                                |
| `--accent`             | `#A78BFA` | `#7C3AED`          | Links, destaques, IA      | 5,7:1 sobre surface dark ✅    |
| `--success`            | `#22C55E` | `#15803D`          | Concluída                 | 7,9:1 / 5,0:1 ✅               |
| `--warning`            | `#FBBF24` | `#B45309`          | Atenção, HIGH             | 9,2:1 / 5,0:1 ✅               |
| `--danger`             | `#FCA5A5` | `#B91C1C`          | Atrasada, URGENT, excluir | 5,3:1 / 5,3:1 sobre o badge ✅ |
| `--info`               | `#93C5FD` | `#1D4ED8`          | Em andamento              | 5,5:1 / 5,5:1 sobre o badge ✅ |

**Refinamentos em relação ao briefing, e por quê:**

- Texto branco sobre `#8B5CF6` tem **4,23:1**, abaixo do AA (4,5:1) para texto normal. Por isso o botão primário usa `#7C3AED` (5,7:1) no fundo e reserva o `#8B5CF6` para hover, foco e elementos não textuais no dark mode.
- `#22C55E`, `#F59E0B` e `#EF4444` funcionam como cor de ícone e fundo no dark, mas falham como texto sobre branco. No light mode usamos tons mais escuros da mesma família.
- **Fase 5 (axe):** texto colorido sobre o próprio fundo suave (`danger` sobre `danger-soft`) ficava em 3,9:1 a 4,2:1. `danger` e `info` foram escurecidos no claro e clareados no escuro; a medida vale também sobre `surface-raised` (cartões do Kanban e modais). O botão destrutivo continua `#DC2626` com texto branco (4,8:1).
- Os badges de status e prioridade sempre combinam **cor + ícone + texto**. A cor nunca é a única pista.

**Escala de prioridade:** LOW = neutro (`muted`), MEDIUM = `info`, HIGH = `warning`, URGENT = `danger` com ícone de chama.
**Status:** PENDING = neutro (círculo vazio), IN_PROGRESS = `info` (círculo meio cheio), COMPLETED = `success` (check), CANCELLED = `muted` com texto riscado.

### 2.2 Tipografia

| Token            | Valor                                                                                                                                                                                                                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--font-sans`    | **Inter Variable** (UI), com `font-feature-settings: "cv11", "ss01"`. Geist também foi avaliada: é ótima, mas é a fonte "padrão" de muitos produtos recentes e tem menos cobertura de pesos variáveis e de diacríticos testados em pt-BR. Inter + Space Grotesk dá uma identidade mais própria |
| `--font-display` | **Space Grotesk** (títulos e números do dashboard), que dá a personalidade                                                                                                                                                                                                                     |
| `--font-mono`    | JetBrains Mono (IDs, código no chat)                                                                                                                                                                                                                                                           |
| Escala (rem)     | xs 0.75 · sm 0.875 · base 0.9375 (15 px) · lg 1.125 · xl 1.25 · 2xl 1.5 · 3xl 1.875 · 4xl 2.25                                                                                                                                                                                                 |
| Pesos            | 400 · 500 · 600 (Space Grotesk: 500 · 700)                                                                                                                                                                                                                                                     |
| Line-height      | 1.5 (texto) · 1.2 (títulos)                                                                                                                                                                                                                                                                    |

As fontes são servidas localmente via `@fontsource-variable`, sem chamadas a CDN de terceiros.

### 2.3 Espaçamento, raios, sombras, transições, breakpoints

- **Espaço:** escala de 4 px (`1 = 4px` … `16 = 64px`), padrão do Tailwind.
- **Raios:** `--radius-sm 6px` (badges) · `--radius-md 10px` (inputs, botões) · `--radius-lg 14px` (cards) · `--radius-xl 20px` (modais) · `full` (avatares, pills).
- **Sombras (light):** `sm 0 1px 2px rgb(23 21 37 / .06)` · `md 0 4px 12px rgb(23 21 37 / .08)` · `lg 0 12px 32px rgb(23 21 37 / .12)`. No dark, a elevação vem da cor de superfície + `--glow: 0 0 0 1px rgb(139 92 246 / .35), 0 8px 24px rgb(139 92 246 / .12)`.
- **Transições:** `--ease-out: cubic-bezier(.2,.8,.2,1)` · `fast 120ms` (hover) · `base 200ms` (popover, toggle) · `slow 320ms` (painéis). Com `prefers-reduced-motion`, as durações caem para 0 ms.
- **Breakpoints:** `sm 640` · `md 768` · `lg 1024` · `xl 1280` · `2xl 1536`. Layout mobile-first a partir de 360 px.
- **Z-index:** dropdown 50 · sticky 60 · modal 100 · toast 110.

## 3. Componentes

Base: **shadcn/ui** (Radix por baixo, com a11y pronta), customizado com os tokens. Os componentes ficam no repositório (shadcn copia o código), então não há lock-in de biblioteca.

| Camada                           | Componentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Primitivos** (`components/ui`) | Button (primary, secondary, ghost, outline, destructive; sm/md/lg; `loading`), Input, Textarea, Select, Checkbox, DatePicker, Modal/Dialog, AlertDialog (confirmação destrutiva), DropdownMenu, Tooltip, Toast (Sonner), Badge, Card, Skeleton, Tabs, Sheet (painel lateral), Avatar, Separator, ScrollArea                                                                                                                                                                                                                                                     |
| **Comuns** (`components/common`) | PriorityBadge, StatusBadge, DueDateLabel (relativa: "amanhã", "atrasada 2 d"), EmptyState (ilustração Δ + CTA), ErrorState (com "tentar de novo"), PageHeader, StatCard, ThemeToggle, Logo                                                                                                                                                                                                                                                                                                                                                                      |
| **Layout** (`layouts`)           | AppShell = Sidebar (colapsável; vira drawer no mobile) + Navbar (busca de tarefas, tema, avatar) + área de conteúdo; AuthLayout (split com visual da marca)                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Features**                     | TaskCard, TaskForm, TaskFilters, TaskDetailSheet, TaskHistoryTimeline · KanbanBoard, KanbanColumn · CalendarMonth, CalendarWeek, DayTaskList · DashboardStats, PriorityDonut, ProductivityChart, ActivityFeed · ChatPanel, ChatMessage, ToolActionChip, ConfirmationCard, AIThinkingIndicator, ConversationList · **ActivityTrace** (timeline de passos com ícone do agente, ferramenta, status, duração e horário), AgentBadge · **NotificationBell**, NotificationList · HistoryTabs · ProviderStatusCard (modelo, status, uso de hoje, aviso de privacidade) |

**Estados obrigatórios** em toda tela que carrega dados: _loading_ (skeleton com o formato do conteúdo, não um spinner genérico), _empty_ (EmptyState com ação), _error_ (ErrorState com retry e `requestId`) e _success_ (toast discreto em mutações).

**Provedor indisponível ou sem cota:** o chat mostra um estado próprio (não um erro genérico) com o motivo, o horário de reset da cota e um atalho para Configurações. O resto do app continua normal.

**AIThinkingIndicator:** o Δ pulsa (opacidade e escala, 1,2 s) com o texto "Deltask AI está pensando…". Na v1 (requisição e resposta) o rótulo é fixo, com um aviso extra após 10 s ("modelos locais podem levar até um minuto"); etapas em tempo real ("Consultando suas tarefas…") chegam com streaming na v2.

## 4. Telas (estrutura)

1. **Login / Cadastro:** split screen. À esquerda, formulário; à direita, painel da marca com um Δ animado e uma frase-produto. No mobile, só o formulário.
2. **Dashboard:** saudação no fuso do usuário + 5 StatCards (total, pendentes, em andamento, concluídas, atrasadas) + PriorityDonut + ProductivityChart (barras de 7 e 30 dias) + ActivityFeed (ações da IA com marca Δ) + "Próximos prazos".
3. **Tarefas (lista):** barra de filtros (status, prioridade, data, busca, ordenação) persistida na URL, tabela densa no desktop e cards no mobile, TaskDetailSheet lateral com histórico.
4. **Kanban:** 4 colunas com contagem; drag & drop com `@dnd-kit` (suporta teclado); no mobile, colunas em carrossel com snap.
5. **Calendário:** alternância Mês/Semana, pontos coloridos por prioridade, dia com atraso marcado, clique abre a lista do dia e os detalhes.
6. **Assistente:** lista de conversas (sidebar secundária) + chat. Mensagens do agente mostram ToolActionChips ("✓ Tarefa criada: Estudar Node.js · amanhã") com link. Ações destrutivas aparecem como ConfirmationCard com prévia. Sugestões de prompts no estado vazio. Também existe um **painel flutuante** (⌘J) acessível de qualquer página.
7. **Histórico:** abas Tarefas (timeline com origem USER/AGENT e diff antes/depois), Agente (lista de execuções; ao abrir, o ActivityTrace completo) e Conversas.
8. **AI Activity Trace:** dentro do chat, recolhido sob cada resposta ("Ver como o Deltask trabalhou"); em tela cheia pela aba Agente. Cada agente tem cor e ícone próprios (Orchestrator = Δ, Task = check, Planning = mapa, Priority = bandeira) e cada passo mostra status com ícone + texto.
9. **Configurações:** seções Perfil (dados, fuso com busca, senha), Aparência (tema sistema/claro/escuro), Notificações (antecedência do aviso) e Assistente (ProviderStatusCard para cada provedor configurado, escolha do provedor, aviso de privacidade do Gemini gratuito, informações do assistente e das ferramentas).
10. **Notificações:** sino na Navbar com contador; popover com a lista e "marcar todas como lidas".

## 5. Acessibilidade

- Contraste AA verificado nos tokens (tabela acima); foco visível com `--ring` de 2 px na cor primária.
- Navegação completa por teclado, incluindo arrastar no Kanban (anúncios via `aria-live`).
- `aria-live="polite"` para as respostas do chat; o indicador "pensando" tem texto para leitores de tela.
- Alvos de toque de pelo menos 44×44 px no mobile.
- Testes automatizados com `axe` (vitest-axe) nos componentes principais.

## 6. Próximo passo (Fase 2)

Antes das páginas, entrego um **storybook leve** (página `/dev/design-system`, disponível só em desenvolvimento) com todos os tokens e componentes em dark e light, para a sua aprovação visual.
