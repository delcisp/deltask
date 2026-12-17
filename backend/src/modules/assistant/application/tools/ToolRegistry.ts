import { ToolName } from '@deltask/shared';
import { z } from 'zod';
import type { JsonSchema, ToolSpec } from '../ports/LlmProvider.js';
import type { Specialist, ToolDefinition } from './types.js';

/** Ferramentas de cada especialista (ai-agents.md §3). `listTasks` é compartilhada. */
export const SPECIALIST_TOOLS: Record<Specialist, readonly ToolName[]> = {
  task: ['createTask', 'listTasks', 'getTaskById', 'updateTask', 'deleteTask', 'completeTask'],
  priority: [
    'getOverdueTasks',
    'getTasksByPriority',
    'getTasksByDate',
    'getTaskSummary',
    'reorganizeTasks',
    'listTasks',
  ],
  planning: ['createTaskPlan', 'getTasksByDate', 'listTasks'],
};

type Entry = { definition: ToolDefinition; jsonSchema: JsonSchema };

/** Allowlist fixa: só nomes de `ToolName` existem, cada um com o seu JSON Schema. */
export class ToolRegistry {
  private readonly entries = new Map<string, Entry>();

  constructor(definitions: ToolDefinition[]) {
    for (const definition of definitions) {
      if (!ToolName.includes(definition.name))
        throw new Error(`Ferramenta fora da allowlist: ${definition.name}`);
      this.entries.set(definition.name, {
        definition,
        jsonSchema: toJsonSchema(definition.argsSchema),
      });
    }
  }

  get(name: string): Entry | undefined {
    return this.entries.get(name);
  }

  has(name: string): name is ToolName {
    return this.entries.has(name);
  }

  names(): ToolName[] {
    return [...this.entries.keys()] as ToolName[];
  }

  specs(names: Iterable<ToolName>): ToolSpec[] {
    const specs: ToolSpec[] = [];
    for (const name of new Set(names)) {
      const entry = this.entries.get(name);
      if (entry) {
        specs.push({
          name,
          description: entry.definition.description,
          parameters: entry.jsonSchema,
        });
      }
    }
    return specs;
  }
}

/** Zod 4 → JSON Schema, sem `$schema` (o Gemini recusa campos desconhecidos). */
export function toJsonSchema(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as JsonSchema;
  delete json.$schema;
  return json;
}

type PropertySchema = { type?: string; enum?: unknown[]; items?: PropertySchema };

/**
 * Normaliza antes do Zod (ai-agents.md §4): `null` e strings vazias viram ausentes, números e
 * booleanos em texto são convertidos e enums aceitam minúsculas. Modelos pequenos erram
 * muito nisso, e corrigir aqui economiza uma retentativa.
 */
export function normalizeArgs(raw: unknown, schema: JsonSchema): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const properties = (schema.properties ?? {}) as Record<string, PropertySchema>;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    result[key] = coerce(value, properties[key]);
  }
  return result;
}

function coerce(value: unknown, schema: PropertySchema | undefined): unknown {
  if (!schema) return value;
  if (schema.enum && typeof value === 'string') {
    const match = schema.enum.find(
      (option) => typeof option === 'string' && option.toLowerCase() === value.trim().toLowerCase(),
    );
    return match ?? value;
  }
  if ((schema.type === 'number' || schema.type === 'integer') && typeof value === 'string') {
    const n = Number(value.trim().replace(',', '.'));
    return Number.isFinite(n) ? n : value;
  }
  if (schema.type === 'boolean' && typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true' || v === 'sim') return true;
    if (v === 'false' || v === 'não' || v === 'nao') return false;
  }
  if (schema.type === 'array') {
    const list = typeof value === 'string' ? value.split(',').map((s) => s.trim()) : value;
    return Array.isArray(list) ? list.map((item) => coerce(item, schema.items)) : value;
  }
  return value;
}
