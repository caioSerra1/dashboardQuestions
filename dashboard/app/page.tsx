"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Play, History } from "lucide-react";

import { WORKFLOWS, WORKFLOW_BY_ID, type WorkflowStatus } from "../lib/workflows";
import {
  type ExecutionsResponse,
  type RunningResponse,
  fetcher
} from "../lib/api";
import { connectEventStream } from "../lib/events";
import { formatDateTime, formatDuration } from "../lib/format";
import { Badge } from "../components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from "../components/ui/card";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "../components/ui/dialog";
import { Progress } from "../components/ui/progress";
import { cn } from "../lib/utils";

interface WorkflowCardState {
  status: WorkflowStatus;
  progress: number;
  lastExecutionAt?: string;
  durationMs?: number;
}

const initialState = () => {
  const state: Record<string, WorkflowCardState> = {};
  for (const workflow of WORKFLOWS) {
    state[workflow.id] = {
      status: "idle",
      progress: 0
    };
  }
  return state;
};

const statusLabels: Record<WorkflowStatus, { label: string; variant: "default" | "success" | "destructive" | "warning" }> = {
  idle: { label: "Parado", variant: "default" },
  running: { label: "Executando", variant: "warning" },
  success: { label: "Sucesso", variant: "success" },
  error: { label: "Erro", variant: "destructive" }
};

const clampProgress = (value?: number) => {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, value));
};

const readString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const readNumber = (value: unknown): number | undefined =>
  typeof value === "number" ? value : undefined;

const computeDuration = (startedAt?: string, finishedAt?: string) => {
  if (!startedAt) return undefined;
  const start = new Date(startedAt).getTime();
  const finish = finishedAt ? new Date(finishedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(finish)) {
    return undefined;
  }
  return Math.max(0, finish - start);
};

export default function DashboardPage() {
  const [workflowsState, setWorkflowsState] = useState<Record<string, WorkflowCardState>>(initialState);
  const [selectedWorkflow, setSelectedWorkflow] = useState<string | null>(null);

  const { data: runningData } = useSWR<RunningResponse>("/running", fetcher, {
    refreshInterval: 5000
  });

  const { data: executionsData } = useSWR<ExecutionsResponse>("/executions?limit=150", fetcher, {
    refreshInterval: 60_000
  });

  useEffect(() => {
    const disconnect = connectEventStream((event) => {
      const workflowId = event.payload.workflowId as string | undefined;
      if (!workflowId || !WORKFLOW_BY_ID.has(workflowId)) return;

      setWorkflowsState((previous) => {
        const current = previous[workflowId] ?? { status: "idle", progress: 0 };
        const payload = event.payload as Record<string, unknown>;
        const executionPayload = (payload.execution as Record<string, unknown>) ?? {};
        const jobData = (payload.jobData as Record<string, unknown>) ?? {};
        const dataPayload = (payload.data as Record<string, unknown>) ?? {};

        switch (event.type) {
          case "executionStarted": {
            const startedAt =
              readString(payload.startedAt) ?? readString(executionPayload.startedAt);
            return {
              ...previous,
              [workflowId]: {
                status: "running",
                progress: 5,
                lastExecutionAt: startedAt,
                durationMs: computeDuration(startedAt)
              }
            };
          }
          case "executionFinished": {
            const status = readString(payload.status) === "success" ? "success" : "error";
            const startedAt =
              readString(payload.startedAt) ?? readString(executionPayload.startedAt);
            const finishedAt =
              readString(payload.finishedAt) ??
              readString(executionPayload.finishedAt) ??
              readString(payload.stoppedAt);
            return {
              ...previous,
              [workflowId]: {
                status,
                progress: 100,
                lastExecutionAt: finishedAt ?? startedAt,
                durationMs: computeDuration(startedAt, finishedAt)
              }
            };
          }
          case "completed": {
            const finishedAt = readString(payload.timestamp) ?? new Date().toISOString();
            const startedAt = readString(jobData.startedAt) ?? current.lastExecutionAt;
            return {
              ...previous,
              [workflowId]: {
                status: "success",
                progress: 100,
                lastExecutionAt: finishedAt,
                durationMs: computeDuration(startedAt, finishedAt)
              }
            };
          }
          case "failed": {
            const finishedAt = readString(payload.failedAt) ?? new Date().toISOString();
            const startedAt = readString(jobData.startedAt) ?? current.lastExecutionAt;
            return {
              ...previous,
              [workflowId]: {
                status: "error",
                progress: 100,
                lastExecutionAt: finishedAt,
                durationMs: computeDuration(startedAt, finishedAt)
              }
            };
          }
          case "progress": {
            const rawProgress = readNumber(payload.progress) ?? readNumber(dataPayload.progress);
            const startedAt = readString(jobData.startedAt) ?? current.lastExecutionAt;
            return {
              ...previous,
              [workflowId]: {
                status: "running",
                progress: clampProgress(rawProgress),
                lastExecutionAt: startedAt,
                durationMs: computeDuration(startedAt)
              }
            };
          }
          default:
            return previous;
        }
      });
    });

    return () => {
      disconnect();
    };
  }, []);

  useEffect(() => {
    if (!runningData) return;

    setWorkflowsState((previous) => {
      const next = { ...previous };
      const runningIds = new Set<string>();

      for (const execution of runningData.data) {
        runningIds.add(execution.workflowId);
        const durationMs = computeDuration(execution.startedAt);
        next[execution.workflowId] = {
          status: "running",
          progress: clampProgress(execution.progress ?? 10),
          lastExecutionAt: execution.startedAt,
          durationMs
        };
      }

      for (const workflow of WORKFLOWS) {
        if (!runningIds.has(workflow.id)) {
          const current = next[workflow.id];
          if (current?.status === "running") {
            next[workflow.id] = {
              ...current,
              status: "idle",
              progress: 0
            };
          }
        }
      }

      return next;
    });
  }, [runningData]);

  useEffect(() => {
    if (!executionsData) return;

    setWorkflowsState((previous) => {
      const next = { ...previous };
      for (const workflow of WORKFLOWS) {
        const latest = executionsData.data.find((item) => item.workflowId === workflow.id);
        if (!latest) continue;

        const current = next[workflow.id];
        if (current?.status === "running") {
          continue;
        }

        const finishedAt = latest.finishedAt ?? latest.stoppedAt ?? latest.startedAt;
        next[workflow.id] = {
          status: latest.status === "error" ? "error" : "success",
          progress: latest.status === "success" ? 100 : 0,
          lastExecutionAt: finishedAt,
          durationMs: computeDuration(latest.startedAt, finishedAt)
        };
      }
      return next;
    });
  }, [executionsData]);

  const chartData = useMemo(() => {
    if (!executionsData) return [] as Array<{ day: string; success: number; error: number }>;

    const now = new Date();
    const buckets = new Map<string, { success: number; error: number }>();

    for (let i = 13; i >= 0; i -= 1) {
      const date = new Date(now);
      date.setDate(now.getDate() - i);
      const key = date.toISOString().slice(0, 10);
      buckets.set(key, { success: 0, error: 0 });
    }

    for (const execution of executionsData.data) {
      const finishedAt = execution.finishedAt ?? execution.stoppedAt ?? execution.startedAt;
      if (!finishedAt) continue;
      const key = new Date(finishedAt).toISOString().slice(0, 10);
      if (!buckets.has(key)) continue;
      if (execution.status === "error") {
        buckets.get(key)!.error += 1;
      } else if (execution.status === "success") {
        buckets.get(key)!.success += 1;
      }
    }

    return Array.from(buckets.entries()).map(([day, value]) => ({ day, ...value }));
  }, [executionsData]);

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-8 p-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Painel n8n</h1>
          <p className="text-sm text-muted-foreground">
            Monitoramento em tempo real dos workflows críticos.
          </p>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {WORKFLOWS.map((workflow) => {
          const state = workflowsState[workflow.id];
          const status = statusLabels[state?.status ?? "idle"];

          return (
            <Card key={workflow.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">{workflow.label}</CardTitle>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>
                <CardDescription>
                  Última execução: {formatDateTime(state?.lastExecutionAt)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Play className={cn("h-4 w-4", state?.status === "running" ? "text-primary" : "text-muted-foreground")} />
                  Duração: {formatDuration(state?.durationMs)}
                </div>
                <Progress value={state?.progress ?? 0} />
              </CardContent>
              <CardFooter className="justify-end">
                <Dialog open={selectedWorkflow === workflow.id} onOpenChange={(open) => setSelectedWorkflow(open ? workflow.id : null)}>
                  <DialogTrigger asChild>
                    <Button variant="outline">
                      <History className="mr-2 h-4 w-4" /> Ver histórico
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Histórico – {workflow.label}</DialogTitle>
                      <DialogDescription>
                        Últimas 25 execuções registradas pelo n8n.
                      </DialogDescription>
                    </DialogHeader>
                    <WorkflowHistory workflowId={workflow.id} open={selectedWorkflow === workflow.id} />
                  </DialogContent>
                </Dialog>
              </CardFooter>
            </Card>
          );
        })}
      </section>

      <section className="rounded-lg border bg-card p-6">
        <h2 className="text-lg font-semibold">Execuções nos últimos 14 dias</h2>
        <p className="text-sm text-muted-foreground">
          Total de execuções finalizadas com sucesso ou erro por dia.
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer>
            <AreaChart data={chartData} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", borderRadius: 8 }} />
              <Legend />
              <Area type="monotone" dataKey="success" stackId="1" stroke="#22c55e" fill="#22c55e" name="Sucesso" />
              <Area type="monotone" dataKey="error" stackId="1" stroke="#ef4444" fill="#ef4444" name="Erro" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </main>
  );
}

function WorkflowHistory({ workflowId, open }: { workflowId: string; open: boolean }) {
  const { data, isLoading } = useSWR<ExecutionsResponse>(
    open ? `/executions?workflowId=${workflowId}&limit=25` : null,
    fetcher,
    {
      refreshInterval: open ? 30_000 : 0
    }
  );

  return (
    <div className="mt-4 max-h-[60vh] overflow-y-auto">
      <table className="min-w-full divide-y divide-border text-sm">
        <thead className="sticky top-0 bg-background">
          <tr>
            <th className="px-3 py-2 text-left font-medium">ID</th>
            <th className="px-3 py-2 text-left font-medium">Status</th>
            <th className="px-3 py-2 text-left font-medium">Início</th>
            <th className="px-3 py-2 text-left font-medium">Fim</th>
            <th className="px-3 py-2 text-left font-medium">Duração</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading && (
            <tr>
              <td className="px-3 py-4 text-muted-foreground" colSpan={5}>
                Carregando histórico...
              </td>
            </tr>
          )}
          {data?.data.map((execution) => {
            const status = execution.status === "error" ? statusLabels.error : statusLabels.success;
            const finishedAt = execution.finishedAt ?? execution.stoppedAt;
            return (
              <tr key={execution.id} className="hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-xs">{execution.id}</td>
                <td className="px-3 py-2">
                  <Badge variant={status.variant}>{status.label}</Badge>
                </td>
                <td className="px-3 py-2">{formatDateTime(execution.startedAt)}</td>
                <td className="px-3 py-2">{formatDateTime(finishedAt)}</td>
                <td className="px-3 py-2">{formatDuration(computeDuration(execution.startedAt, finishedAt))}</td>
              </tr>
            );
          })}
          {!isLoading && data?.data.length === 0 && (
            <tr>
              <td className="px-3 py-4 text-muted-foreground" colSpan={5}>
                Nenhuma execução encontrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
