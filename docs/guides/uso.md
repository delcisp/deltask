# Como usar

Um passeio pelas telas. As imagens estão em [`docs/assets/screenshots`](../assets/screenshots).

## Dashboard

Resumo com números reais: total, pendentes, em andamento, concluídas e atrasadas; produtividade em 7 ou 30 dias (no seu fuso); prioridades em aberto; próximos prazos e atividade recente.

## Tarefas

Lista com busca (ignora maiúsculas e acentos), filtros por status e prioridade, ordenação e paginação. Cada tarefa tem título, descrição em Markdown, prioridade (baixa, média, alta, urgente), status e prazo opcional (dia inteiro ou com hora).

- **Nova tarefa:** botão no topo de qualquer página.
- **Concluir:** a caixa ao lado do título. Clicar de novo reabre.
- **Editar ou excluir:** menu `⋯` da tarefa. A exclusão pede confirmação.

Tarefas atrasadas aparecem em vermelho.

## Kanban

Quatro colunas: Pendente, Em andamento, Concluída e Cancelada. Arraste um cartão entre colunas ou use o menu `⋯` do cartão (também funciona pelo teclado). Movimentos que o sistema não permite não são oferecidos. Se a gravação falhar, o cartão volta ao lugar e aparece um aviso.

## Calendário

Visões de mês e de semana, no seu fuso horário. Selecione um dia para ver as tarefas dele e use **Nova tarefa neste dia** para criar uma com aquele prazo.

## Assistente (Deltask AI)

Converse em português, na página **Assistente** ou no painel flutuante (**Ctrl+J** ou **⌘J** em qualquer página).

Exemplos:

- "Crie uma tarefa para estudar Node.js amanhã às 19h"
- "Quais são minhas tarefas atrasadas?"
- "Organize minhas tarefas desta semana por prioridade"
- "Monte um plano de estudos de React em 2 semanas"
- "Apague a tarefa da conta de luz"

Regras que valem sempre:

- **Criar uma tarefa** acontece direto.
- **Excluir, mudar várias tarefas ou criar um plano** mostra um cartão com o que vai mudar. Nada acontece até você clicar em confirmar. O cartão expira em 10 minutos.
- **"Ver como o Deltask trabalhou"** mostra cada passo da resposta: o que foi entendido, quais ferramentas rodaram e o resultado. Mostra fatos, não o raciocínio do modelo.
- O assistente só enxerga e altera as suas tarefas.

## Notificações

O sino no topo avisa sobre tarefas que vencem em breve, tarefas atrasadas, tarefas concluídas e ações feitas pelo assistente.

## Histórico

Todas as mudanças nas suas tarefas, suas e do assistente, com filtro por origem.

## Configurações

- **Perfil:** nome, e-mail (pede a senha atual) e fuso horário.
- **Aparência:** tema claro, escuro ou o do sistema.
- **Provedores:** qual IA o assistente usa, entre as que o servidor tem configuradas.
- **Segurança:** troca de senha.
