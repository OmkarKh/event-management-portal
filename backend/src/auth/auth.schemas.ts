import { z } from 'zod';

export const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9_.-]{3,40}$/,
      'Use 3-40 letters, numbers, dots, underscores or hyphens.',
    ),
  password: z.string().min(1).max(128),
});
export type Credentials = z.infer<typeof credentials>;

export const signupCredentials = credentials.extend({
  password: credentials.shape.password.min(10).regex(/\S/),
});

export const newAccount = signupCredentials.extend({
  role: z.enum(['user', 'admin']).default('user'),
});
