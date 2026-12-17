import type { ThemePreference } from '@deltask/shared';
import { Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { useTheme } from '@/features/theme/ThemeContext';

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'LIGHT', label: 'Claro', icon: Sun },
  { value: 'DARK', label: 'Escuro', icon: Moon },
  { value: 'SYSTEM', label: 'Sistema', icon: Monitor },
];

export function ThemeToggle({ onChange }: { onChange?: (value: ThemePreference) => void }) {
  const { resolved, setPreference } = useTheme();
  const Icon = resolved === 'dark' ? Moon : Sun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Alterar tema">
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {OPTIONS.map(({ value, label, icon: ItemIcon }) => (
          <DropdownMenuItem
            key={value}
            onSelect={() => {
              setPreference(value);
              onChange?.(value);
            }}
          >
            <ItemIcon /> {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
