import 'dotenv/config';
import { z } from 'zod';

export const env = z.object({
  PAYMENT_SIMULATION: z.enum(['succeeded', 'failed']).default('succeeded'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CURSOR_SECRET: z.string().min(32).optional(),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
}).parse(process.env);
