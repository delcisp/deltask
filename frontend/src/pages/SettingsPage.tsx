import { PageHeader } from '@/components/common/PageHeader';
import { AppearanceSection } from '@/features/settings/AppearanceSection';
import { PasswordSection } from '@/features/settings/PasswordSection';
import { ProfileSection } from '@/features/settings/ProfileSection';

export function SettingsPage() {
  return (
    <div className="grid gap-8">
      <PageHeader title="Configurações" description="Perfil, segurança e aparência." />
      <div className="grid gap-6">
        <ProfileSection />
        <PasswordSection />
        <AppearanceSection />
      </div>
    </div>
  );
}
