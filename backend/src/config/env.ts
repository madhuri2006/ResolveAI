import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(5000),

  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  FRONTEND_URL: z
    .string()
    .url()
    .refine(
      (value) => {
        const protocol = new URL(value).protocol;
        return protocol === "http:" || protocol === "https:";
      },
      "FRONTEND_URL must use HTTP or HTTPS"
    ),

  DATABASE_URL: z.string().min(1),

  JWT_SECRET: z.string().min(
    32,
    "JWT_SECRET must contain at least 32 characters"
  ),

  GEMINI_API_KEY: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().optional()
  ),

  REDIS_URL: z.string().default("redis://localhost:6379"),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Environment validation failed:",
    parsedEnv.error.flatten().fieldErrors
  );
  process.exit(1);
}

export const env = parsedEnv.data;