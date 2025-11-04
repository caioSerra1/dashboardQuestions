export type WorkflowStatus = "idle" | "running" | "success" | "error";

export interface WorkflowMeta {
  id: string;
  label: string;
}

export const WORKFLOWS: WorkflowMeta[] = [
  { id: "azoNJBOw2i4CVa5D", label: "GRAN" },
  { id: "kQSPF02sj5cqWt7A", label: "AUTORAIS" },
  { id: "yIe2BWuLFQB56jEW", label: "COMENTARIOS" }
];

export const WORKFLOW_BY_ID = new Map(WORKFLOWS.map((workflow) => [workflow.id, workflow]));
