import express, { type Request, type Response } from "express";
import cors, { type CorsOptions } from "cors";
import { randomUUID } from "node:crypto";
import { config } from "./env.js";
import { WORKFLOWS, WORKFLOW_IDS, WORKFLOW_LABELS } from "./constants.js";
import {
  fetchExecutionsByStatus,
  fetchRunningExecutions
} from "./services/n8nClient.js";
import { registerClient } from "./events/sse.js";
import { startN8nPushListener } from "./events/n8nPush.js";
import { startQueueListener } from "./events/queueListener.js";

const app = express();

const allowedOrigins = config.frontendOrigin
  .split(/[,\s]+/)
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions: CorsOptions = {
  origin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  }
};

app.use(cors(corsOptions));

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

app.get("/workflows", (_req: Request, res: Response) => {
  res.json({ data: WORKFLOWS });
});

app.get("/running", async (_req: Request, res: Response) => {
  try {
    const running = await fetchRunningExecutions();
    res.json({ data: running });
  } catch (error) {
    console.error("Failed to load running executions", error);
    res.status(502).json({ error: "Failed to load running executions" });
  }
});

app.get("/executions", async (req: Request, res: Response) => {
  const { status, limit: limitParam, workflowId } = req.query as {
    status?: string;
    limit?: string;
    workflowId?: string;
  };
  const parsedLimit = Number(limitParam ?? 25);
  const limit = Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 25, 250);

  const statuses = status
    ? [status].filter((value): value is "success" | "error" =>
        value === "success" || value === "error"
      )
    : (['success', 'error'] as const);

  if (status && statuses.length === 0) {
    return res
      .status(400)
      .json({ error: "status must be either 'success' or 'error'" });
  }

  const workflowsToFetch = workflowId
    ? [workflowId].filter((value): value is string => WORKFLOW_IDS.has(value))
    : WORKFLOWS.map((workflow) => workflow.id);

  try {
    const results = await Promise.all(
      workflowsToFetch.flatMap((workflow) =>
        statuses.map((statusValue) =>
          fetchExecutionsByStatus(statusValue, limit, workflow)
        )
      )
    );

    const data = results
      .flat()
      .sort((a, b) => {
        const aDate = a.finishedAt ?? a.startedAt ?? "";
        const bDate = b.finishedAt ?? b.startedAt ?? "";
        return bDate.localeCompare(aDate);
      })
      .map((execution) => ({
        ...execution,
        workflowLabel: WORKFLOW_LABELS[execution.workflowId] ?? execution.workflowId
      }));

    res.json({ data });
  } catch (error) {
    console.error("Failed to load executions", error);
    res.status(502).json({ error: "Failed to load executions" });
  }
});

app.get("/events", (req: Request, res: Response) => {
  const requestOrigin = req.get("origin");
  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
  }

  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const id = randomUUID();
  registerClient(id, res);
});

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

const server = app.listen(config.port, () => {
  console.log(`BFF listening on port ${config.port}`);
});

startN8nPushListener();
startQueueListener().catch((error) => {
  console.error("Failed to start queue listener", error);
});

const shutdown = () => {
  console.log("Shutting down BFF...");
  server.close(() => process.exit(0));
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
