# Demo roteirizada (5 minutos)

Roteiro para apresentar o Deltask numa entrevista ou num vídeo. Cada bloco diz o que fazer e o que destacar.

## Antes de começar

```bash
docker compose up -d --build
npm run seed:demo -- --url=http://localhost:8080
```

- Entre com `demo@deltask.local` / `deltask-demo1` em http://localhost:8080.
- Deixe o assistente pronto: Ollama com um modelo carregado (mande uma mensagem de teste antes, para o modelo já estar na memória) ou Gemini configurado. Veja [Configurar a IA](configurar-ia.md).
- Para gravar, use uma janela de 1280 × 800 e o tema claro.

Com o seed, a conta tem 17 tarefas: 2 atrasadas, 2 para hoje, 4 concluídas, o resto ao longo das próximas semanas. Rodar o seed de novo não duplica nada. Para recomeçar do zero: `docker compose down -v`.

## 1. Dashboard (30 s)

- Mostre os cartões de resumo e a tarefa **atrasada** em vermelho.
- **Destaque:** os números vêm de consultas no banco, no fuso do usuário. Troque o gráfico entre 7 e 30 dias.

## 2. Tarefas e Kanban (1 min)

- Em **Tarefas**, busque "relatorio" (sem acento): acha "Enviar relatório mensal de despesas".
- Em **Kanban**, arraste "Preparar slides da reunião de planejamento" para **Em andamento**.
- **Destaque:** a mudança vai para o Histórico, e transições inválidas não são oferecidas. Tudo funciona também pelo teclado.

## 3. Assistente: criação direta (1 min)

Abra **Assistente** e escreva:

> Crie uma tarefa para estudar Node.js amanhã às 19h

- A tarefa aparece criada, com um selo verde.
- Clique em **Ver como o Deltask trabalhou**.
- **Destaque:** o trace mostra fatos (intenção, ferramenta chamada, resultado, tempo), não o raciocínio do modelo. A data "amanhã às 19h" é resolvida no servidor, no fuso do usuário.

## 4. Assistente: confirmação humana (1 min)

> Apague a tarefa da conta de luz

- Aparece o cartão **Precisa da sua aprovação** com a tarefa exata.
- Espere um segundo antes de clicar: nada foi apagado ainda.
- Clique em **Excluir**.
- **Destaque:** a confirmação é verificada pelo servidor, fora do modelo. Mesmo que um texto malicioso numa tarefa tente mandar o modelo apagar tudo, nada destrutivo acontece sem esse clique. O cartão expira em 10 minutos.

## 5. Painel em qualquer página (30 s)

- Vá para o **Calendário** e aperte **Ctrl+J** (ou ⌘J).
- Pergunte: "Quais são minhas tarefas atrasadas?"
- **Destaque:** o mesmo assistente, sem sair da tela.

## 6. Fechamento (1 min)

- **Configurações → Provedores:** Ollama local, Gemini ou Groq, todos sem custo.
- **Tema escuro** pelo ícone de sol/lua.
- Pontos técnicos para comentar:
  - Monólito modular em TypeScript, contratos Zod compartilhados entre frontend e backend.
  - Orquestração de IA própria, sem framework, com especialistas e 12 ferramentas.
  - 200+ testes, E2E em 3 tamanhos de tela, axe sem violações sérias, p95 abaixo de 50 ms com 10 mil tarefas por usuário ([relatório de qualidade](../quality-report.md)).

## Se algo der errado

| Situação                         | O que fazer                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Assistente demora                | Modelo local frio. Fale sobre o trace e o fallback enquanto espera, ou use o Gemini                                         |
| O modelo não chamou a ferramenta | Reformule de forma mais direta ("Crie a tarefa X para amanhã"). Modelos pequenos erram; por isso há o conjunto de avaliação |
| Cartão expirou                   | Peça de novo. O 410 é intencional: confirmação velha não executa                                                            |
