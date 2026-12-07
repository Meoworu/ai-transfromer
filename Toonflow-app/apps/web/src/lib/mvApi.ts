import axios from "axios";
import { readNodeModels } from "@toonflow/nodes-scaffold/nodeAi";
export type MvStageId = "lyrics" | "script" | "assets" | "video" | "assemble";
export type MvNarrativeMode = "storyline" | "moodboard" | "performanceMix";
export type MvCreativeDirection = { mood: string; narrativeMode: MvNarrativeMode; directorNotes?: string };
export type MvDirectorBible = { themeAndArc: string; colorAndLighting: string; worldSetting: string; coreMetaphors: string; cameraStrategy: string; updatedAt?: number };
export type MvAsset = { id: string; category: "character" | "scene" | "prop"; name: string; description: string; imagePath?: string; status: string; error?: string; globalAssetPath?: string; updatedAt: number };
export type MvShot = { id: string; order: number; title: string; lyricExcerpt?: string; visualPrompt: string; motionPrompt: string; durationSeconds: number; assetIds: string[]; keyframePath?: string; keyframeStatus: string; keyframeError?: string; videoPath?: string; videoStatus: string; videoError?: string; updatedAt: number };
export type MvProject = { id: string; songName: string; style: string; aspectRatio: string; resolution: string; durationSeconds: number; currentStage: MvStageId; stageStatuses: Record<MvStageId, string>; stages: Record<MvStageId, { status: string; outputRevision: number }>; models: Record<string, string>; lyrics: string; audio?: { fileName: string; relativePath: string; durationSeconds?: number }; creativeDirection?: MvCreativeDirection; directorBible?: MvDirectorBible; script: string; assets: MvAsset[]; shots: MvShot[]; assemble: { status: string; progress: number; videoPath?: string; error?: string; shotCount: number; hasAudioTrack: boolean }; }
export type MvModelOption = { providerId: string; providerLabel?: string; modelId: string; label?: string; type?: "image" | "video" | "audio" };
export type MvModelCatalog = { text: MvModelOption[]; image: MvModelOption[]; video: MvModelOption[] };
export async function listMvModels(): Promise<MvModelCatalog> {
  const [textResult, mediaResult] = await Promise.allSettled([
    readNodeModels<MvModelOption>("language"),
    readNodeModels<MvModelOption>("media"),
  ]);
  const text = textResult.status === "fulfilled" && Array.isArray(textResult.value) ? textResult.value : [];
  const media = mediaResult.status === "fulfilled" && Array.isArray(mediaResult.value) ? mediaResult.value : [];
  return {
    text,
    image: media.filter(item => item.type === "image"),
    video: media.filter(item => item.type === "video"),
  };
}
const workspaceHeaders = { "x-toonflow-workspace": "1" };
function unwrapError(error: unknown): never {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message) throw Object.assign(new Error(message), { status: error.response?.status });
  }
  throw error;
}
export async function mvPost<T = any>(path: string, data?: unknown) {
  try { return (await axios.post(`/api/mv/${path}`, data, { headers: workspaceHeaders, timeout: 180000 })).data.data as T; }
  catch (error) { unwrapError(error); }
}
export async function mvPut<T = any>(path: string, data?: unknown) {
  try { return (await axios.put(`/api/mv/${path}`, data, { headers: workspaceHeaders, timeout: 60000 })).data.data as T; }
  catch (error) { unwrapError(error); }
}
export async function mvDelete<T = any>(path: string) {
  try { return (await axios.delete(`/api/mv/${path}`, { headers: workspaceHeaders, timeout: 30000 })).data.data as T; }
  catch (error) { unwrapError(error); }
}
export async function mvGet<T = any>(path: string) {
  try { return (await axios.get(`/api/mv/${path}`, { headers: workspaceHeaders, timeout: 30000 })).data.data as T; }
  catch (error) { unwrapError(error); }
}
export const mvMedia = (projectId: string, path: string, download = false) => `/api/mv/media?projectId=${encodeURIComponent(projectId)}&path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
