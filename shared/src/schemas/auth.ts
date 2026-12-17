import { z } from 'zod';
import { emailSchema, nameSchema, passwordSchema, timezoneSchema } from './common.js';
import { userSchema } from './user.js';

export const registerInputSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    timezone: timezoneSchema.optional(),
  })
  .strict();
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const loginInputSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, { message: 'Informe a senha' }).max(200),
  })
  .strict();
export type LoginInput = z.infer<typeof loginInputSchema>;

export const authResponseSchema = z.object({
  user: userSchema,
  accessToken: z.string(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
});
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
