import { ToggleGroup } from 'radix-ui';
import { cn } from '@/lib/cn';

type Option<T extends string> = { value: T; label: string };

/**
 * Escolha de uma opção que muda a mesma vista (ex.: 7 ou 30 dias). Não é aba: abas apontam
 * para painéis (`aria-controls`) e o axe acusa quando o painel não existe. Aqui cada opção é
 * um `radio` dentro de um grupo rotulado, com navegação pelas setas.
 */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange(value: T): void;
  options: Option<T>[];
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Clicar na opção já marcada não desmarca tudo.
      onValueChange={(v) => v && onValueChange(v as T)}
      aria-label={label}
      className={cn('inline-flex gap-1 rounded-md bg-muted p-1', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className="rounded-sm px-3 py-1.5 text-sm text-muted-foreground transition-colors data-[state=on]:bg-surface data-[state=on]:text-foreground data-[state=on]:shadow-sm"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
