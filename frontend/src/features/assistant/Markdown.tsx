import { Fragment, type ReactNode } from 'react';

/**
 * Markdown mínimo e seguro para as respostas do assistente (security.md §5, LLM05): negrito,
 * itálico, código, listas e links http(s). Nada de HTML nem imagens: tudo vira texto do React,
 * então uma resposta manipulada não consegue injetar markup nem exfiltrar dados por URL de imagem.
 */
export function Markdown({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className="grid gap-2 break-words">
      {blocks.map((block, i) => {
        if ('items' in block) {
          const List = block.type;
          return (
            <List
              key={i}
              className={`grid gap-1 pl-5 ${block.type === 'ul' ? 'list-disc' : 'list-decimal'}`}
            >
              {block.items.map((item, j) => (
                <li key={j}>{inline(item)}</li>
              ))}
            </List>
          );
        }
        if (block.type === 'code') {
          return (
            <pre key={i} className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">
              {block.text}
            </pre>
          );
        }
        if (block.type === 'heading') {
          return (
            <p key={i} className="font-display font-medium">
              {inline(block.text)}
            </p>
          );
        }
        return (
          <p key={i}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

type Block =
  | { type: 'p'; lines: string[] }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'code'; text: string }
  | { type: 'heading'; text: string };

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim().startsWith('```')) {
      const body: string[] = [];
      while (++i < lines.length && !lines[i]!.trim().startsWith('```')) body.push(lines[i]!);
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    if (bullet) {
      if (last?.type === 'ul') last.items.push(bullet[1]!);
      else blocks.push({ type: 'ul', items: [bullet[1]!] });
    } else if (numbered) {
      if (last?.type === 'ol') last.items.push(numbered[1]!);
      else blocks.push({ type: 'ol', items: [numbered[1]!] });
    } else if (heading) {
      blocks.push({ type: 'heading', text: heading[1]! });
    } else if (!line.trim()) {
      if (last && last.type !== 'p') continue;
      if (last?.type === 'p' && last.lines.length) blocks.push({ type: 'p', lines: [] });
    } else if (last?.type === 'p') {
      last.lines.push(line);
    } else {
      blocks.push({ type: 'p', lines: [line] });
    }
  }
  return blocks.filter((b) => b.type !== 'p' || b.lines.length > 0);
}

const TOKEN =
  /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const token = match[0];
    const at = match.index;
    if (at > last) out.push(text.slice(last, at));
    const key = `${at}`;
    if (token.startsWith('**') || token.startsWith('__')) {
      out.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      out.push(
        <code key={key} className="rounded bg-muted px-1 font-mono text-[0.85em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token) ?? [];
      // Só http(s): javascript:, data: e afins viram texto.
      out.push(
        href && /^https?:\/\//i.test(href) ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-accent underline"
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    } else {
      out.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
