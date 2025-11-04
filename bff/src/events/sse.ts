import type { Response } from "express";
import { WORKFLOW_IDS } from "../constants.js";
import { eventBus, type WorkflowEvent } from "./eventBus.js";

export interface SSEClient {
  id: string;
  res: Response;
}

const clients = new Map<string, SSEClient>();

const serializeEvent = (event: WorkflowEvent) =>
  `event: workflowEvent\ndata: ${JSON.stringify(event)}\n\n`;

export const registerClient = (id: string, res: Response) => {
  clients.set(id, { id, res });

  res.write(": connected\n\n");

  const handler = (event: WorkflowEvent) => {
    const workflowId = event.payload.workflowId as string | undefined;
    if (workflowId && !WORKFLOW_IDS.has(workflowId)) {
      return;
    }

    res.write(serializeEvent(event));
  };

  const keepAlive = setInterval(() => {
    res.write(": ping\n\n");
  }, 25_000);

  res.on("close", () => {
    clearInterval(keepAlive);
    eventBus.offEvent(handler);
    clients.delete(id);
  });

  eventBus.onEvent(handler);
};

export const broadcastEvent = (event: WorkflowEvent) => {
  for (const client of clients.values()) {
    const workflowId = event.payload.workflowId as string | undefined;
    if (workflowId && !WORKFLOW_IDS.has(workflowId)) {
      continue;
    }

    client.res.write(serializeEvent(event));
  }
};
