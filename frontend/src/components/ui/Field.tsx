import { Label as LabelPrimitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactElement, cloneElement } from 'react';
import { cn } from '@/lib/cn';

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn('text-sm font-medium text-foreground', className)}
      {...props}
    />
  );
}

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
  /**
   * Id do controle quando o filho não é o próprio controle (ex.: `Controller` com `Select`):
   * passe o mesmo id para o `SelectTrigger`, senão o rótulo não fica ligado a ele.
   */
  controlId?: string;
  children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
};

/** Label + controle + mensagem de erro, com ids e aria ligados automaticamente. */
export function Field({ label, error, hint, controlId, children }: FieldProps) {
  const generatedId = useId();
  const id = controlId ?? generatedId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // A dica continua visível junto com o erro, para o leitor de tela não perder a regra.
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {cloneElement(children, {
        id,
        'aria-invalid': Boolean(error) || undefined,
        'aria-describedby': describedBy,
      })}
      {error && (
        <p id={errorId} className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
