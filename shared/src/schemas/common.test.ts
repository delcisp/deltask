import { describe, expect, it } from 'vitest';
import { emailSchema, passwordSchema, timezoneSchema } from './common.js';

describe('passwordSchema', () => {
  it('aceita senha com letras e números', () => {
    expect(passwordSchema.safeParse('senhaForte1').success).toBe(true);
  });

  it.each([
    ['curta', 'abc12'],
    ['sem número', 'somenteletras'],
    ['sem letra', '12345678'],
    ['acima de 72 bytes', 'á1'.repeat(30)],
  ])('rejeita senha %s', (_label, value) => {
    expect(passwordSchema.safeParse(value).success).toBe(false);
  });
});

describe('emailSchema', () => {
  it('normaliza para minúsculas e remove espaços', () => {
    expect(emailSchema.parse('  Ana@Example.COM ')).toBe('ana@example.com');
  });
});

describe('timezoneSchema', () => {
  it('aceita fuso IANA e rejeita valor inválido', () => {
    expect(timezoneSchema.safeParse('America/Sao_Paulo').success).toBe(true);
    expect(timezoneSchema.safeParse('Marte/Base_Alfa').success).toBe(false);
  });
});
