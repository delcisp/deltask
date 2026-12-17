# ADR-002: Injeção de dependências por composition root manual

- Status: Proposto · Data: 2026-12-17

## Alternativas

tsyringe ou inversify (decorators + reflect-metadata) versus factories explícitas em `container.ts`.

## Decisão

Composition root manual: `createApp(deps)` recebe as dependências e os testes injetam fakes.

## Motivos

Zero dependências, tipagem completa, sem a configuração experimental de decorators e com um fluxo fácil de ler. Com cerca de 30 serviços, um container não se paga.

## Consequências

− O `container.ts` cresce linearmente. Se passar de cerca de 300 linhas, dividimos em um arquivo por módulo.
