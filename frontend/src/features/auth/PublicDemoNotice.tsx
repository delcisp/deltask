import { TriangleAlert } from 'lucide-react';

/** Ligado no build da demo online (VITE_PUBLIC_DEMO=true). Ver docs/guides/deploy.md. */
export const isPublicDemo = import.meta.env.VITE_PUBLIC_DEMO === 'true';

/** Aviso exibido no cadastro e no login da demo pública. */
export function PublicDemoNotice() {
  if (!isPublicDemo) return null;
  return (
    <aside
      aria-label="Aviso da demonstração"
      className="flex gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm text-foreground"
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      <p>
        <strong className="font-medium">Demonstração pública.</strong> Não use dados reais nem uma
        senha que você usa em outro lugar. As mensagens do assistente vão para o Gemini (plano
        gratuito), e o Google pode usá-las para melhorar os produtos dele. As contas podem ser
        apagadas a qualquer momento.
      </p>
    </aside>
  );
}
