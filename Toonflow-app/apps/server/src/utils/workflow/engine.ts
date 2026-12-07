import type { StageState, WorkflowDefinition, WorkflowStageStatus } from "./types";

export function createStageStates<T>(definition: WorkflowDefinition<T>): Record<string, StageState> {
  return Object.fromEntries(definition.stages.map(stage => [stage.id, { id: stage.id, status: "idle", outputRevision: 0 }]));
}

export function updateStage<T>(definition: WorkflowDefinition<T>, states: Record<string, StageState>, id: string, status: WorkflowStageStatus, error?: string) {
  const stage = definition.stages.find(item => item.id === id);
  if (!stage) throw new Error(`Unknown workflow stage: ${id}`);
  const next = Object.fromEntries(Object.entries(states).map(([key, value]) => [key, { ...value }]));
  const current = next[id]!;
  current.status = status;
  current.updatedAt = Date.now();
  current.error = error;
  if (status === "completed") current.outputRevision++;
  if (status === "completed" || status === "failed") {
    const changed = new Set([id]);
    let updated = true;
    while (updated) {
      updated = false;
      for (const candidate of definition.stages) {
        if (changed.has(candidate.id) || !candidate.dependsOn.some(dependency => changed.has(dependency))) continue;
        changed.add(candidate.id);
        updated = true;
        if (next[candidate.id]?.status === "completed") { next[candidate.id]!.status = "stale"; next[candidate.id]!.updatedAt = Date.now(); }
      }
    }
  }
  return next;
}
