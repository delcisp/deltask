import { z } from 'zod';
import { AiProviderId, ThemePreference } from '../enums.js';
import { emailSchema, nameSchema, passwordSchema, timezoneSchema } from './common.js';

export const userSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  timezone: z.string(),
  theme: z.enum(ThemePreference),
  aiProvider: z.enum(AiProviderId).nullable(),
  dueSoonHours: z.number().int(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type User = z.infer<typeof userSchema>;

export const updateProfileInputSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    timezone: timezoneSchema.optional(),
    currentPassword: z.string().max(200).optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.email !== undefined || v.timezone !== undefined, {
    message: 'Informe pelo menos um campo para alterar',
  });
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;

export const updatePreferencesInputSchema = z
  .object({
    theme: z.enum(ThemePreference).optional(),
    aiProvider: z.enum(AiProviderId).nullable().optional(),
    dueSoonHours: z.number().int().min(1).max(168).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Informe pelo menos uma preferência',
  });
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesInputSchema>;

export const changePasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: passwordSchema,
  })
  .strict();
export type ChangePasswordInput = z.infer<typeof changePasswordInputSchema>;

export const deleteAccountInputSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
  })
  .strict();
export type DeleteAccountInput = z.infer<typeof deleteAccountInputSchema>;
