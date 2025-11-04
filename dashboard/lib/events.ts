import { apiUrl } from "./api";

export type WorkflowEventMessage = {
  source: "n8n" | "queue";
  type: string;
  payload: Record<string, unknown> & { workflowId?: string };
};

export type WorkflowEventHandler = (event: WorkflowEventMessage) => void;

export const connectEventStream = (handler: WorkflowEventHandler) => {
  const eventSource = new EventSource(apiUrl("/events"));

  const listener = (event: MessageEvent<string>) => {
    try {
      const parsed: WorkflowEventMessage = JSON.parse(event.data);
      handler(parsed);
    } catch (error) {
      console.error("Failed to parse SSE message", error);
    }
  };

  eventSource.addEventListener("workflowEvent", listener as EventListener);

  return () => {
    eventSource.removeEventListener("workflowEvent", listener as EventListener);
    eventSource.close();
  };
};
