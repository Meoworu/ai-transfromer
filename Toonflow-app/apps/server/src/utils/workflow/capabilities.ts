import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeAtomic } from "@toonflow/file";
import type { MediaGenerationRequest, MediaReference } from "@toonflow/tools-scaffold/runtime";
import { join } from "node:path";
import type { CreativeDirection, DirectorVisualBible } from "./types";
import type { MvProject } from "../mv/types";
import * as mediaTasks from "@/utils/media/tasks";
import { modelGateway } from "@/utils/multiTenant";
import u from "@/utils";

const narrativeModeLabels: Record<string, string> = {
  storyline: "剧情故事线（围绕主角关系与起承转合推进完整叙事）",
  moodboard: "意识流意境（以情绪氛围、色彩隐喻与意象蒙太奇为主）",
  performanceMix: "舞台表演与剧情穿插（歌手表演张力与剧情片段交替呼应）",
};

export function buildCreativeDirectionText(direction?: CreativeDirection): string {
  if (!direction) return "";
  const parts: string[] = [];
  if (direction.mood?.trim()) parts.push(`情绪基调：${direction.mood.trim()}`);
  if (direction.narrativeMode) parts.push(`叙事模式：${narrativeModeLabels[direction.narrativeMode] ?? direction.narrativeMode}`);
  if (direction.directorNotes?.trim()) parts.push(`导演补充构思：${direction.directorNotes.trim()}`);
  return parts.join("；");
}

export function buildVisualBibleContext(bible: DirectorVisualBible | undefined, scope: "full" | "assets" | "visual" | "storyboard" | "motion"): string {
  if (!bible) return "";
  const lines: string[] = [];
  if ((scope === "full" || scope === "storyboard") && bible.themeAndArc?.trim()) lines.push(`核心主题与情绪弧线：${bible.themeAndArc.trim()}`);
  if ((scope === "full" || scope === "assets" || scope === "visual") && bible.colorAndLighting?.trim()) lines.push(`主色调与光影基调：${bible.colorAndLighting.trim()}`);
  if ((scope === "full" || scope === "assets" || scope === "visual") && bible.worldSetting?.trim()) lines.push(`时代背景与世界观：${bible.worldSetting.trim()}`);
  if ((scope === "full" || scope === "assets" || scope === "storyboard") && bible.coreMetaphors?.trim()) lines.push(`贯穿全片核心视觉隐喻：${bible.coreMetaphors.trim()}`);
  if ((scope === "full" || scope === "storyboard" || scope === "motion") && bible.cameraStrategy?.trim()) lines.push(`镜头节奏与运镜策略：${bible.cameraStrategy.trim()}`);
  return lines.join("\n");
}

export function detectMediaMimeType(path: string): string {
  if (/\.jpe?g$/i.test(path)) return "image/jpeg";
  if (/\.webp$/i.test(path)) return "image/webp";
  return "image/png";
}

export async function generateDirectorBibleAndScript(project: MvProject, providerId: string, modelId: string, instruction = ""): Promise<{ directorBible: DirectorVisualBible; script: string }> {
  const directionText = buildCreativeDirectionText(project.creativeDirection);
  const extra = instruction.trim() ? `\n补充指令：${instruction.trim()}` : "";
  const prompt = `你是资深 MV 导演与视觉总监。请先为歌曲《${project.songName}》制定「全片导演视觉圣经」，再严格依据该圣经创作连贯的 MV 视觉剧本。
项目规格：风格=${project.style}，画面比例=${project.aspectRatio}，目标时长=${project.durationSeconds}秒。
${directionText ? `创作方向：${directionText}\n` : ""}${extra}
核心创作原则：
1. 严禁把歌词逐句字面直译成孤立画面，严禁副歌简单重复；
2. 必须围绕统一的情绪弧线（前奏→主歌→副歌→尾声）与 1~2 个贯穿全片的视觉隐喻/母题推进画面。
只返回一个 JSON 对象，格式如下：
{
  "directorBible": {
    "themeAndArc": "核心主题与情绪弧线",
    "colorAndLighting": "主色调与光影基调",
    "worldSetting": "时代背景与世界观设定",
    "coreMetaphors": "贯穿全片的核心视觉隐喻/母题",
    "cameraStrategy": "镜头节奏与运镜策略"
  },
  "script": "完整结构化 MV 视觉剧本文本"
}
歌词：
${project.lyrics}`;
  const raw = await completeJson(providerId, modelId, prompt, "object");
  const parsed = JSON.parse(raw) as { directorBible?: Partial<DirectorVisualBible>; script?: unknown };
  const script = typeof parsed?.script === "string" ? parsed.script.trim() : "";
  if (!script || !parsed?.directorBible || typeof parsed.directorBible !== "object") {
    throw new Error("模型返回的导演圣经与剧本格式无效，请重试");
  }
  const bible = parsed.directorBible;
  return {
    directorBible: {
      themeAndArc: String(bible.themeAndArc ?? "").trim().slice(0, 2000),
      colorAndLighting: String(bible.colorAndLighting ?? "").trim().slice(0, 1000),
      worldSetting: String(bible.worldSetting ?? "").trim().slice(0, 1000),
      coreMetaphors: String(bible.coreMetaphors ?? "").trim().slice(0, 1000),
      cameraStrategy: String(bible.cameraStrategy ?? "").trim().slice(0, 1000),
      updatedAt: Date.now(),
    },
    script,
  };
}

export async function adaptScript(project: MvProject, providerId: string, modelId: string, instruction = "") {
  const directionText = buildCreativeDirectionText(project.creativeDirection);
  const bibleText = buildVisualBibleContext(project.directorBible, "full");
  const extra = instruction.trim() ? `\n补充要求：${instruction.trim()}` : "";
  return completeText(providerId, modelId, `请严格遵循以下导演视觉圣经与创作方向，将歌词改写成连贯的 MV 视觉剧本（风格：${project.style}，画面比例：${project.aspectRatio}，目标时长：${project.durationSeconds} 秒）。
${directionText ? `创作方向：${directionText}\n` : ""}${bibleText ? `导演视觉圣经：\n${bibleText}\n` : ""}${extra}
要求：禁止逐字机械直译歌词，请直接输出完整结构化剧本文本（包含场景段落、角色动作与画面氛围）。
歌词：
${project.lyrics}`);
}
export async function extractAssets(project: MvProject, providerId: string, modelId: string) {
  const bibleText = buildVisualBibleContext(project.directorBible, "assets");
  const value = await completeJson(providerId, modelId, `从以下 MV 剧本提取视觉资产（风格：${project.style}），只返回 JSON 数组，每项含 category(仅限 "character" | "scene" | "prop"), name, description。
${bibleText ? `请遵循以下导演视觉圣经（将核心隐喻物纳入道具/场景，并统一时代感与色调描述）：\n${bibleText}\n` : ""}剧本：
${project.script}`);
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("模型返回的资产格式无效");
  return parsed;
}
export async function splitStoryboard(project: MvProject, providerId: string, modelId: string, maxShotDuration = 10) {
  const cappedDuration = Math.max(1, Math.min(maxShotDuration, 10));
  const bibleText = buildVisualBibleContext(project.directorBible, "storyboard");
  const value = await completeJson(providerId, modelId, `将以下 MV 剧本拆分为有序分镜（风格：${project.style}，比例：${project.aspectRatio}），只返回 JSON 数组，每项含 title, lyricExcerpt, visualPrompt, motionPrompt, durationSeconds(整数或小数，1 到 ${cappedDuration} 秒), assetIds([])。分镜总时长约 ${project.durationSeconds} 秒。
${bibleText ? `请遵循以下导演视觉圣经的节奏与隐喻脉络：\n${bibleText}\n` : ""}剧本：
${project.script}`);
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("模型返回的分镜格式无效");
  return parsed;
}
async function completeText(providerId: string, modelId: string, prompt: string) {
  const configured = await u.ai.getConfiguredModel(providerId, modelId);
  const stream = u.ai.streamAi(configured, { messages: [{ role: "user", content: prompt, timestamp: Date.now() }] }, new AbortController().signal);
  for await (const _event of stream) { /* consume */ }
  const result = await stream.result();
  if (result.stopReason === "error") throw new Error(result.errorMessage || "模型请求失败");
  return result.content.filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text").map(part => part.text).join("").trim();
}
async function completeJson(providerId: string, modelId: string, prompt: string, expect: "object" | "array" = "array") {
  const text = await completeText(providerId, modelId, prompt);
  const json = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text;
  if (expect === "object") {
    const objectStart = json.indexOf("{");
    if (objectStart >= 0) return json.slice(objectStart, json.lastIndexOf("}") + 1);
  }
  const start = json.indexOf("[");
  if (start >= 0) return json.slice(start, json.lastIndexOf("]") + 1);
  const objectStart = json.indexOf("{");
  return objectStart >= 0 ? json.slice(objectStart, json.lastIndexOf("}") + 1) : json;
}
async function runMediaGeneration(projectDir: string, type: "image" | "video", request: MediaGenerationRequest) {
  if (modelGateway.enabled()) {
    const taskId = randomUUID();
    await mediaTasks.start(projectDir, taskId, type, request, {});
    return mediaTasks.wait(projectDir, taskId);
  }
  return u.mediaGeneration.generateMedia(projectDir, type, request);
}
export async function generateAssetImage(projectDir: string, prompt: string, providerId: string, modelId: string, outputPath: string, options?: { ratio?: string; images?: MediaReference[] }) {
  const [file] = await runMediaGeneration(projectDir, "image", { providerId, modelId, prompt, outputDirectory: "assets", ...(options?.ratio ? { ratio: options.ratio } : {}), ...(options?.images?.length ? { images: options.images } : {}) });
  if (!file) throw new Error("图片生成无结果");
  const extension = file.mimeType === "image/jpeg" ? "jpg" : file.mimeType.split("/")[1]?.replace("+xml", "") || "png";
  const target = outputPath.replace(/\.[^.]+$/, `.${extension}`);
  await writeAtomic(join(projectDir, target), await readFile(join(projectDir, file.path)));
  return target;
}
export async function generateShotKeyframe(projectDir: string, prompt: string, providerId: string, modelId: string, outputPath: string, options?: { ratio?: string; images?: MediaReference[] }) {
  return generateAssetImage(projectDir, prompt, providerId, modelId, outputPath, options);
}
export async function generateShotVideo(projectDir: string, prompt: string, imagePath: string, providerId: string, modelId: string, outputPath: string, duration: number, options?: { ratio?: string; resolution?: string }) {
  const imageMimeType = detectMediaMimeType(imagePath);
  const [file] = await runMediaGeneration(projectDir, "video", { providerId, modelId, prompt, firstFrame: { path: imagePath, mimeType: imageMimeType }, duration, outputDirectory: "videos", ...(options?.ratio ? { ratio: options.ratio } : {}), ...(options?.resolution ? { resolution: options.resolution } : {}) });
  if (!file) throw new Error("视频生成无结果");
  const extension = file.mimeType === "video/webm" ? "webm" : "mp4";
  const target = outputPath.replace(/\.[^.]+$/, `.${extension}`);
  await writeAtomic(join(projectDir, target), await readFile(join(projectDir, file.path)));
  return target;
}
export async function assembleVideo(projectDir: string, project: MvProject, shotPaths: string[], audioPath?: string, onProgress?: (progress: number) => void) {
  await mkdir(join(projectDir, "output"), { recursive: true });
  const ffmpeg = await u.ffmpeg.createWorkspaceFfmpeg(projectDir);
  const output = `output/${randomUUID()}.mp4`;
  // Fluent ffmpeg applies one shared scale/pad/fps/pixel format pipeline and strips source audio.
  const size = project.resolution === "1080p" ? (project.aspectRatio === "9:16" ? "1080x1920" : project.aspectRatio === "1:1" ? "1080x1080" : "1920x1080") : (project.aspectRatio === "9:16" ? "720x1280" : project.aspectRatio === "1:1" ? "720x720" : "1280x720");
  const command = ffmpeg();
  shotPaths.forEach(path => command.input(path));
  if (audioPath) command.input(audioPath);
  const filters = shotPaths.map((_, index) => `[${index}:v]scale=${size}:force_original_aspect_ratio=increase,crop=${size},fps=30,setsar=1,format=yuv420p[v${index}]`);
  filters.push(`${shotPaths.map((_, index) => `[v${index}]`).join("")}concat=n=${shotPaths.length}:v=1:a=0[vout]`);
  command.complexFilter(filters).outputOptions(["-map", "[vout]", ...(audioPath ? ["-map", `${shotPaths.length}:a:0`, "-af", "apad", "-shortest", "-c:a", "aac"] : ["-an"]), "-c:v", "libx264", "-pix_fmt", "yuv420p"]);
  return new Promise<string>((resolve, reject) => command.output(output).on("progress", event => onProgress?.(Math.min(99, Math.max(5, Math.round(event.percent || 5)))))
    .on("end", () => resolve(output)).on("error", reject).run());
}
