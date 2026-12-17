import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './apiClient';

/**
 * Leva os erros de campo da API (422) para o formulário.
 * Retorna a mensagem geral quando o erro não é de um campo específico.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) return 'Não foi possível conectar. Verifique sua conexão.';
  let handled = false;
  for (const item of error.problem?.errors ?? []) {
    if ((fields as readonly string[]).includes(item.path)) {
      setError(item.path as Path<T>, { message: item.message });
      handled = true;
    }
  }
  return handled ? null : error.message;
}
