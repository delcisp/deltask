import { updateProfileInputSchema, type UpdateProfileInput } from '@deltask/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/features/auth/AuthContext';
import { applyServerErrors } from '@/lib/formErrors';
import { supportedTimeZones, timeZoneLabel } from '@/lib/timezones';
import { useUpdateProfile } from './useSettings';

export function ProfileSection() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const [formError, setFormError] = useState<string | null>(null);
  const zones = useMemo(() => supportedTimeZones(), []);
  const form = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileInputSchema),
    values: { name: user?.name ?? '', email: user?.email ?? '', timezone: user?.timezone ?? '' },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const email = useWatch({ control: form.control, name: 'email' });
  const emailChanged = email?.trim().toLowerCase() !== user?.email;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const payload: UpdateProfileInput = { name: values.name, timezone: values.timezone };
    if (emailChanged)
      Object.assign(payload, { email: values.email, currentPassword: values.currentPassword });
    try {
      await update.mutateAsync(payload);
      form.reset({ ...values, currentPassword: '' });
    } catch (error) {
      setFormError(
        applyServerErrors(error, form.setError, ['name', 'email', 'timezone', 'currentPassword']),
      );
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perfil</CardTitle>
        <CardDescription>Seu nome, e-mail e o fuso usado em prazos e lembretes.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" error={errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
          <Field label="E-mail" error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </Field>
          <Field
            label="Fuso horário"
            error={errors.timezone?.message}
            hint="Digite para buscar, por exemplo: Sao Paulo."
          >
            <Input list="timezones" autoComplete="off" {...form.register('timezone')} />
          </Field>
          <datalist id="timezones">
            {zones.map((zone) => (
              <option key={zone} value={zone} label={timeZoneLabel(zone)} />
            ))}
          </datalist>
          {emailChanged && (
            <Field
              label="Senha atual"
              error={errors.currentPassword?.message}
              hint="Obrigatória para trocar o e-mail."
            >
              <Input
                type="password"
                autoComplete="current-password"
                {...form.register('currentPassword')}
              />
            </Field>
          )}
          {formError && (
            <p role="alert" className="text-sm text-danger sm:col-span-2">
              {formError}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              Salvar perfil
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
