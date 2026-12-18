import { registerInputSchema, type RegisterInput } from '@deltask/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/features/auth/AuthContext';
import { PublicDemoNotice } from '@/features/auth/PublicDemoNotice';
import { applyServerErrors } from '@/lib/formErrors';
import { browserTimeZone } from '@/lib/timezones';

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerInputSchema),
    defaultValues: { name: '', email: '', password: '', timezone: browserTimeZone() },
  });
  const { errors, isSubmitting } = form.formState;
  const timezone = useWatch({ control: form.control, name: 'timezone' });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser(values);
      navigate('/', { replace: true });
    } catch (error) {
      setFormError(
        applyServerErrors(error, form.setError, ['name', 'email', 'password', 'timezone']),
      );
    }
  });

  return (
    <div className="grid gap-6 animate-fade-in">
      <div className="grid gap-1">
        <h1 className="font-display text-2xl font-bold">Crie sua conta</h1>
        <p className="text-sm text-muted-foreground">
          Leva menos de um minuto. Sem cartão, sem custo.
        </p>
      </div>
      <PublicDemoNotice />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <Field label="Nome" error={errors.name?.message}>
          <Input autoComplete="name" {...form.register('name')} />
        </Field>
        <Field label="E-mail" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Field
          label="Senha"
          error={errors.password?.message}
          hint="Pelo menos 8 caracteres, com letras e números."
        >
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        {formError && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        )}
        <Button type="submit" size="lg" loading={isSubmitting}>
          Criar conta
        </Button>
        <p className="text-xs text-muted-foreground">
          Fuso horário detectado: {timezone}. Você pode mudar depois em Configurações.
        </p>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Já tem conta?{' '}
        <Link to="/login" className="font-medium text-accent hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
