import WebSocket from "ws";
import { setTimeout as wait } from "node:timers/promises";
import { config } from "../env.js";
import { WORKFLOW_IDS } from "../constants.js";
import { eventBus } from "./eventBus.js";

const buildWsUrl = () => {
  const base = config.n8nBaseUrl.replace(/\/$/, "");
  if (base.startsWith("https")) {
    return base.replace(/^https/, "wss") + "/rest/push";
  }
  return base.replace(/^http/, "ws") + "/rest/push";
};

export const startN8nPushListener = () => {
  let retry = 0;

  const connect = async () => {
    const wsUrl = buildWsUrl();
    const socket = new WebSocket(wsUrl, {
      headers: {
        Authorization: `Bearer ${config.n8nApiKey}`
      }
    });

    socket.on("open", () => {
      retry = 0;
      eventBus.emitEvent({
        source: "n8n",
        type: "connection", 
        payload: { status: "connected" }
      });
    });

    socket.on("message", (message: WebSocket.RawData) => {
      try {
        const data = JSON.parse(message.toString());
        const workflowId: string | undefined = data?.data?.workflowId;
        if (workflowId && !WORKFLOW_IDS.has(workflowId)) {
          return;
        }

        eventBus.emitEvent({
          source: "n8n",
          type: data?.event ?? data?.type ?? "message",
          payload: {
            ...data?.data,
            workflowId
          }
        });
      } catch (error) {
        console.error("Failed to parse n8n push message", error);
      }
    });

    socket.on("close", async () => {
      retry += 1;
      const delay = Math.min(30_000, 1000 * 2 ** retry);
      await wait(delay);
      connect();
    });

    socket.on("error", (error: Error) => {
      console.error("n8n push socket error", error);
      socket.close();
    });
  };

  connect().catch((error) => {
    console.error("Failed to start n8n push listener", error);
  });
};
