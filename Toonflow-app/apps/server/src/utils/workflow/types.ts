export type WorkflowStageStatus = "idle" | "running" | "completed" | "failed" | "stale";
export type StageState = { id: string; status: WorkflowStageStatus; updatedAt?: number; error?: string; inputRevision?: number; outputRevision: number };
export type WorkflowStageDefinition<TProject = unknown> = { id: string; label: string; dependsOn: string[]; project?: TProject };
export type WorkflowDefinition<TProject = unknown> = { type: string; version: number; stages: WorkflowStageDefinition<TProject>[] };
