export type WorkflowStageStatus = "idle" | "running" | "completed" | "failed" | "stale";
export type StageState = { id: string; status: WorkflowStageStatus; updatedAt?: number; error?: string; inputRevision?: number; outputRevision: number };
export type WorkflowStageDefinition<TProject = unknown> = { id: string; label: string; dependsOn: string[]; project?: TProject };
export type WorkflowDefinition<TProject = unknown> = { type: string; version: number; stages: WorkflowStageDefinition<TProject>[] };
export type NarrativeMode = "storyline" | "moodboard" | "performanceMix";
export type CreativeDirection = { mood: string; narrativeMode: NarrativeMode; directorNotes?: string };
export type DirectorVisualBible = {
  themeAndArc: string;
  colorAndLighting: string;
  worldSetting: string;
  coreMetaphors: string;
  cameraStrategy: string;
  updatedAt?: number;
};
