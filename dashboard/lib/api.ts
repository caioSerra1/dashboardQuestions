const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export const apiUrl = (path: string) => {
  if (path.startsWith("http")) {
    return path;
  }
  return `${baseUrl}${path}`;
};

export const fetcher = async <T>(path: string): Promise<T> => {
  const response = await fetch(apiUrl(path));
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return (await response.json()) as T;
};

export interface ExecutionItem {
  id: number;
  workflowId: string;
  workflowLabel: string;
  status: "success" | "error" | "running" | "unknown";
  startedAt?: string;
  finishedAt?: string;
  stoppedAt?: string;
}

export interface RunningExecutionItem extends ExecutionItem {
  progress?: number;
}

export interface ExecutionsResponse {
  data: ExecutionItem[];
}

export interface RunningResponse {
  data: RunningExecutionItem[];
}
