import axios from "axios";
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
  const [textResponse, mediaResponse] = await Promise.all([
    axios.get("/api/ai/models"),
    axios.get("/api/ai/media/models"),
  ]);
  const text = Array.isArray(textResponse.data?.data) ? (textResponse.data.data as MvModelOption[]) : [];
  const media = Array.isArray(mediaResponse.data?.data) ? (mediaResponse.data.data as MvModelOption[]) : [];
  return {
    text,
    image: media.filter(item => item.type === "image"),
    video: media.filter(item => item.type === "video"),
  };
}
export async function mvPost<T = any>(path: string, data?: unknown) { return (await axios.post(`/api/mv/${path}`, data)).data.data as T; }
export async function mvPut<T = any>(path: string, data?: unknown) { return (await axios.put(`/api/mv/${path}`, data)).data.data as T; }
export async function mvDelete<T = any>(path: string) { return (await axios.delete(`/api/mv/${path}`)).data.data as T; }
export async function mvGet<T = any>(path: string) { return (await axios.get(`/api/mv/${path}`)).data.data as T; }
export const mvMedia = (projectId: string, path: string, download = false) => `/api/mv/media?projectId=${encodeURIComponent(projectId)}&path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;
