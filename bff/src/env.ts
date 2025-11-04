import "dotenv/config";

const requiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

export const config = {
  port: Number(process.env.PORT ?? 4000),
  n8nBaseUrl: requiredEnv("N8N_BASE_URL"),
  n8nApiKey: requiredEnv("N8N_API_KEY"),
  queueName: process.env.QUEUE_NAME ?? "jobs",
  redis: {
    host: requiredEnv("BULLMQ_REDIS_HOST"),
    port: Number(process.env.BULLMQ_REDIS_PORT ?? 6379),
    username: process.env.BULLMQ_REDIS_USERNAME,
    password: process.env.BULLMQ_REDIS_PASSWORD
  },
  frontendOrigin: requiredEnv("FRONTEND_ORIGIN")
};
