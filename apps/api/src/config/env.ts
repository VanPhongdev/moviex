import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().optional(),
  TEST_DATABASE_URL: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_ORIGIN: z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/)
    .refine(value => URL.canParse(value)).default('http://localhost:5173'),
})

export function validateEnv(input: Record<string, unknown>) {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new Error('Kiểm tra PORT và WEB_ORIGIN trong apps/api/.env')
  }
  return result.data
}
