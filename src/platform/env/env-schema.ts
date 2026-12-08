import { z } from '../config/zod';

const EnvSchema = z.object({
  nodeEnv: z.enum(['development', 'production', 'test']).optional().catch(undefined),
  graphqlUrl: z.url().optional(),
  mockoonUrl: z.url().optional(),
  mainLanguage: z.enum(['uk', 'en']).optional(),
  fallbackLanguage: z.enum(['uk', 'en']).optional(),
  release: z.string().optional(),
  sentryDsn: z.string().optional(),
  sentryEnvironment: z.string().optional(),
  authFailureAlertThreshold: z.coerce.number().int().positive().optional(),
  authFailureAlertWindowMs: z.coerce.number().int().positive().optional(),
  requestTimeoutMs: z.coerce.number().int().positive().optional(),
});

export default EnvSchema;
