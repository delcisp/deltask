import { describe, expect, it } from 'vitest';
import { toolSchemas } from './definitions.js';
import { normalizeArgs, toJsonSchema } from './ToolRegistry.js';

describe('normalizeArgs', () => {
  const schema = toJsonSchema(toolSchemas.updateTask);

  it('remove null e strings vazias e corrige tipos comuns de modelos pequenos', () => {
    expect(
      normalizeArgs(
        { taskId: 'x', title: '', description: null, priority: 'high', clearDueDate: 'true' },
        schema,
      ),
    ).toEqual({ taskId: 'x', priority: 'HIGH', clearDueDate: true });
  });

  it('converte números em texto', () => {
    expect(normalizeArgs({ limit: '5' }, toJsonSchema(toolSchemas.getOverdueTasks))).toEqual({
      limit: 5,
    });
  });

  it('gera JSON Schema plano, sem $schema', () => {
    const json = toJsonSchema(toolSchemas.createTask);
    expect(json.$schema).toBeUndefined();
    expect(json).toMatchObject({ type: 'object', required: ['title'] });
  });
});
