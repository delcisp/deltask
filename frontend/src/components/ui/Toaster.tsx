import { Toaster as SonnerToaster } from 'sonner';
import { useTheme } from '@/features/theme/ThemeContext';

export { toast } from 'sonner';

export function Toaster() {
  const { resolved } = useTheme();
  return (
    <SonnerToaster
      theme={resolved}
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: '!bg-surface-raised !text-foreground !border-border !rounded-md !shadow-lg',
          description: '!text-muted-foreground',
        },
      }}
    />
  );
}
