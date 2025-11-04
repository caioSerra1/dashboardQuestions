import axios from "axios";
import { config } from "../env.js";
import { WORKFLOW_IDS } from "../constants.js";

const client = axios.create({
  baseURL: config.n8nBaseUrl,
  headers: {
    Authorization: `Bearer ${config.n8nApiKey}`
  },
  timeout: 15_000
});

export type ExecutionStatus = "success" | "error" | "waiting" | "running" | "unknown";

export interface ExecutionSummary {
  id: number;
  workflowId: string;
  workflowName?: string;
  status: ExecutionStatus;
  startedAt?: string;
  finishedAt?: string;
  stoppedAt?: string;
}

export interface RunningExecutionSummary extends ExecutionSummary {
  progress?: number;
}

const isAllowedWorkflow = (workflowId?: string): workflowId is string =>
  !!workflowId && WORKFLOW_IDS.has(workflowId);

export const fetchRunningExecutions = async (): Promise<RunningExecutionSummary[]> => {
  const response = await client.get("/rest/executions-current");
  const executions = Array.isArray(response.data) ? response.data : [];

  const normalized: RunningExecutionSummary[] = executions.map((execution: any) => ({
      id: execution.id,
      workflowId: execution.workflowId,
      workflowName: execution.workflowName,
      status: execution.status ?? "running",
      startedAt: execution.startedAt,
      finishedAt: execution.finishedAt,
      stoppedAt: execution.stoppedAt,
      progress: execution.progress
    }));

  return normalized.filter((execution) => isAllowedWorkflow(execution.workflowId));
};

export const fetchExecutionsByStatus = async (
  status: "success" | "error",
  limit: number,
  workflowId: string
): Promise<ExecutionSummary[]> => {
  const response = await client.get("/rest/executions", {
    params: {
      workflowId,
      status,
      limit,
      offset: 0,
      sort: "desc"
    }
  });

  const executions = Array.isArray(response.data?.data)
    ? response.data.data
    : [];

  const normalized: ExecutionSummary[] = executions.map((execution: any) => ({
      id: execution.id,
      workflowId: execution.workflowId,
      workflowName: execution.workflowName,
      status: execution.status ?? status,
      startedAt: execution.startedAt,
      finishedAt: execution.finishedAt,
      stoppedAt: execution.stoppedAt
    }));

  return normalized.filter((execution) => isAllowedWorkflow(execution.workflowId));
};
