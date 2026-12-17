import type { ThemePreference } from '@deltask/shared';
import { Monitor, Moon, Sun } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useTheme } from '@/features/theme/ThemeContext';
import { cn } from '@/lib/cn';
import { useSaveTheme } from './useSettings';

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'SYSTEM', label: 'Sistema', icon: Monitor },
  { value: 'LIGHT', label: 'Claro', icon: Sun },
  { value: 'DARK', label: 'Escuro', icon: Moon },
];

export function AppearanceSection() {
  const { preference, setPreference } = useTheme();
  const save = useSaveTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Aparência</CardTitle>
        <CardDescription>O tema fica salvo no seu perfil.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-3 sm:max-w-md">
          {OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPreference(value);
                  save.mutate(value);
                }}
                className={cn(
                  'flex flex-col items-center gap-2 rounded-lg border p-4 text-sm transition-[border-color,box-shadow]',
                  active ? 'border-primary shadow-glow' : 'border-border hover:border-accent',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
