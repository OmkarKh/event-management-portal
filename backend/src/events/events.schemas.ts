import { DateTime, IANAZone } from 'luxon';
import { z } from 'zod';

export const idSchema = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .pipe(z.number().max(2147483647));

const publishTime = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]((0\d|1[0-3]):[0-5]\d|14:00))$/,
    'Include the UTC offset, e.g. 2027-05-01T18:00:00+05:30.',
  )
  .transform((value) => DateTime.fromISO(value, { zone: 'utc' }))
  .refine(
    (time) => time.isValid && time.year >= 1000 && time.year <= 9999,
    'Invalid publish date.',
  )
  .transform((time) => time.toJSDate());

export const createEventSchema = z.strictObject({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(5000),
  categoryId: idSchema,
  publishAt: publishTime,
});
export type CreateEvent = z.infer<typeof createEventSchema>;

export const listSchema = z.strictObject({
  search: z.string().trim().max(150).optional(),
  categoryId: idSchema.optional(),
  sort: z.enum(['newest', 'oldest']).optional(),
  timeZone: z
    .string()
    .max(80)
    .refine(
      (zone) => IANAZone.isValidZone(zone),
      'Use an IANA time zone such as Asia/Kolkata.',
    )
    .default('UTC'),
  page: idSchema.pipe(z.number().max(100000)).default(1),
  limit: idSchema.pipe(z.number().max(100)).default(20),
});
export const adminListSchema = listSchema.extend({
  status: z.enum(['all', 'published', 'waiting', 'deleted']).default('all'),
});
export type ListOptions = z.infer<typeof adminListSchema>;

export const deleteSchema = z.strictObject({
  mode: z.enum(['temporary', 'permanent']),
  confirm: z.literal('true'),
});
