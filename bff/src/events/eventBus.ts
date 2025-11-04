import { EventEmitter } from "node:events";

export type WorkflowEventPayload = {
  workflowId?: string;
  [key: string]: unknown;
};

export interface WorkflowEvent {
  source: "n8n" | "queue";
  type: string;
  payload: WorkflowEventPayload;
}

class WorkflowEventBus extends EventEmitter {
  emitEvent(event: WorkflowEvent) {
    this.emit("workflowEvent", event);
  }

  onEvent(handler: (event: WorkflowEvent) => void) {
    this.on("workflowEvent", handler);
  }

  offEvent(handler: (event: WorkflowEvent) => void) {
    this.off("workflowEvent", handler);
  }
}

export const eventBus = new WorkflowEventBus();
