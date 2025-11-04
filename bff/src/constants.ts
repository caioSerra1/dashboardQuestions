export type WorkflowDescriptor = {
  id: string;
  label: string;
};

export const WORKFLOWS: WorkflowDescriptor[] = [
  { id: "azoNJBOw2i4CVa5D", label: "GRAN" },
  { id: "kQSPF02sj5cqWt7A", label: "AUTORAIS" },
  { id: "yIe2BWuLFQB56jEW", label: "COMENTARIOS" }
];

export const WORKFLOW_IDS = new Set(WORKFLOWS.map((workflow) => workflow.id));

export const WORKFLOW_LABELS = WORKFLOWS.reduce<Record<string, string>>(
  (acc, workflow) => {
    acc[workflow.id] = workflow.label;
    return acc;
  },
  {}
);
