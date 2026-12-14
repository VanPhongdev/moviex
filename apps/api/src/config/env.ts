import { z } from 'zod'

const schema = z.object({
  AUTH_ACCESS_SECRET: z.string().min(43).optional(),
  AUTH_REFRESH_SECRET: z.string().min(43).optional(),
  OUTBOX_SECRET: z.string().min(43).optional(),
  DATABASE_URL: z.string().optional(),
  TEST_DATABASE_URL: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_ORIGIN: z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}$/)
    .refine(value => URL.canParse(value)).default('http://localhost:5173'),
})

export function validateEnv(input: Record<string, unknown>) {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new Error('Kiểm tra PORT, WEB_ORIGIN và các khóa local.')
  }
  return result.data
}

export function runtimeEnv(input: Record<string, unknown>) {
  const config = validateEnv(input)
  const keys = [config.AUTH_ACCESS_SECRET, config.AUTH_REFRESH_SECRET, config.OUTBOX_SECRET]
  if (keys.includes(undefined) || new Set(keys).size !== keys.length) {
    throw new Error('Cần ba khóa riêng biệt. Chạy npm run auth:keys.')
  }
  return config
}
