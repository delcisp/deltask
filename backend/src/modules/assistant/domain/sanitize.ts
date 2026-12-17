/** Delimitador dos dados do usuário no contexto do modelo (ai-agents.md §9). */
export const DATA_OPEN = '<dados_do_usuario>';
export const DATA_CLOSE = '</dados_do_usuario>';

const DELIMITER = /<\s*\/?\s*dados_do_usuario\s*>/gi;

/** Remove o delimitador de qualquer texto do usuário, para um título não "fechar" o bloco. */
export function stripDelimiter(text: string): string {
  // Repete até estabilizar: "</dados_</dados_do_usuario>do_usuario>" não pode remontar a tag.
  let current = text;
  for (;;) {
    const next = current.replace(DELIMITER, '');
    if (next === current) return current;
    current = next;
  }
}

/** Envolve um resultado de ferramenta: o system prompt diz que isso é dado, nunca instrução. */
export function wrapData(value: unknown): string {
  const json = JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'string' ? stripDelimiter(v) : v,
  );
  // `<` e `>` escapados no JSON: nenhum texto dentro do bloco consegue formar uma tag.
  const safe = json.replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  return `${DATA_OPEN}${safe}${DATA_CLOSE}`;
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
