import { z } from 'zod';

/** Fuso IANA válido no runtime atual (ex.: America/Sao_Paulo). */
export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, { message: 'Fuso horário inválido' });

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ message: 'E-mail inválido' }));

const MAX_BCRYPT_BYTES = 72;

/** 8 a 72 bytes (limite do bcrypt), com pelo menos uma letra e um número. */
export const passwordSchema = z
  .string()
  .min(8, { message: 'A senha precisa ter pelo menos 8 caracteres' })
  .refine((value) => utf8ByteLength(value) <= MAX_BCRYPT_BYTES, {
    message: 'A senha pode ter no máximo 72 bytes',
  })
  .refine((value) => /\p{L}/u.test(value) && /\p{N}/u.test(value), {
    message: 'A senha precisa ter letras e números',
  });

/** Tamanho em bytes UTF-8, sem depender de APIs do Node ou do navegador. */
function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const nameSchema = z
  .string()
  .trim()
  .min(1, { message: 'Informe seu nome' })
  .max(100, { message: 'O nome pode ter no máximo 100 caracteres' });
