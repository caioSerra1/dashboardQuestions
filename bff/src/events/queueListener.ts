import { Queue, QueueEvents } from "bullmq";
import { setTimeout as wait } from "node:timers/promises";
import { config } from "../env.js";
import { WORKFLOW_IDS } from "../constants.js";
import { eventBus } from "./eventBus.js";

const connection = {
  host: config.redis.host,
  port: config.redis.port,
  username: config.redis.username,
  password: config.redis.password
};

const extractWorkflowId = (job: any): string | undefined => {
  return (
    job?.data?.workflowId ||
    job?.data?.workflow?.id ||
    job?.data?.executionId ||
    job?.data?.execution?.workflowId
  );
};

const fetchJobPayload = async (
  queue: Queue,
  jobId: string
): Promise<{ workflowId?: string; jobData: unknown }> => {
  const job = await queue.getJob(jobId);
  if (!job) {
    return { workflowId: undefined, jobData: undefined };
  }

  const workflowId = extractWorkflowId(job);
  return { workflowId, jobData: job.data };
};

type BullQueueEvent = {
  jobId: string;
  progress?: number;
  data?: Record<string, unknown>;
  returnvalue?: unknown;
  failedReason?: string;
  timestamp?: string;
  [key: string]: unknown;
};

export const startQueueListener = async () => {
  const queueEvents = new QueueEvents(config.queueName, { connection });
  const queue = new Queue(config.queueName, { connection });
  await queueEvents.waitUntilReady();

  const emit = async (
    type: "progress" | "completed" | "failed",
    event: BullQueueEvent
  ) => {
    const { workflowId, jobData } = await fetchJobPayload(queue, event.jobId);
    if (workflowId && !WORKFLOW_IDS.has(workflowId)) {
      return;
    }

    eventBus.emitEvent({
      source: "queue",
      type,
      payload: {
        ...event,
        workflowId,
        jobData
      }
    });
  };

  queueEvents.on("progress", ({ jobId, data }: { jobId: string; data: number | object }) => {
    const payload: BullQueueEvent = {
      jobId,
      progress: typeof data === "number" ? data : undefined,
      data: typeof data === "object" ? (data as Record<string, unknown>) : undefined
    };
    void emit("progress", payload);
  });

  queueEvents.on(
    "completed",
    ({ jobId, returnvalue, prev, ...rest }: { jobId: string; returnvalue?: unknown; prev?: string | null }) => {
      const payload: BullQueueEvent = { jobId, returnvalue, prev, ...rest };
      void emit("completed", payload);
    }
  );

  queueEvents.on(
    "failed",
    ({ jobId, failedReason, ...rest }: { jobId: string; failedReason?: string }) => {
      const payload: BullQueueEvent = { jobId, failedReason, ...rest };
      void emit("failed", payload);
    }
  );

  (queueEvents as any).on("closed", async () => {
    let attempt = 0;
    while (true) {
      try {
        await queueEvents.waitUntilReady();
        attempt = 0;
        break;
      } catch (error) {
        attempt += 1;
        const delay = Math.min(30_000, 1000 * 2 ** attempt);
        await wait(delay);
      }
    }
  });
};
