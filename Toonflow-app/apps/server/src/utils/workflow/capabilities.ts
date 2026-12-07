import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeAtomic } from "@toonflow/file";
import type { MediaGenerationRequest, MediaReference } from "@toonflow/tools-scaffold/runtime";
import { join } from "node:path";
import type { MvProject } from "../mv/types";
import * as mediaTasks from "@/utils/media/tasks";
import { modelGateway } from "@/utils/multiTenant";
import u from "@/utils";

export function detectMediaMimeType(path: string): string {
  if (/\.jpe?g$/i.test(path)) return "image/jpeg";
  if (/\.webp$/i.test(path)) return "image/webp";
  return "image/png";
}

export async function adaptScript(project: MvProject, providerId: string, modelId: string, instruction = "") {
  const extra = instruction.trim() ? `\n补充要求：${instruction.trim()}` : "";
  return completeText(providerId, modelId, `请把以下歌词改写成 MV 视觉剧本，风格：${project.style}，画面比例：${project.aspectRatio}，目标时长：${project.durationSeconds} 秒。${extra}\n请直接输出完整结构化剧本文本（包含场景段落、角色动作与画面氛围）。\n歌词：\n${project.lyrics}`);
}
export async function extractAssets(project: MvProject, providerId: string, modelId: string) {
  const value = await completeJson(providerId, modelId, `从以下 MV 剧本提取视觉资产（风格：${project.style}），只返回 JSON 数组，每项含 category(仅限 "character" | "scene" | "prop"), name, description。\n剧本：\n${project.script}`);
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("模型返回的资产格式无效");
  return parsed;
}
export async function splitStoryboard(project: MvProject, providerId: string, modelId: string, maxShotDuration = 10) {
  const cappedDuration = Math.max(1, Math.min(maxShotDuration, 10));
  const value = await completeJson(providerId, modelId, `将以下 MV 剧本拆分为有序分镜（风格：${project.style}，比例：${project.aspectRatio}），只返回 JSON 数组，每项含 title, lyricExcerpt, visualPrompt, motionPrompt, durationSeconds(整数或小数，1 到 ${cappedDuration} 秒), assetIds([])。分镜总时长约 ${project.durationSeconds} 秒。\n剧本：\n${project.script}`);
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
async function completeJson(providerId: string, modelId: string, prompt: string) {
  const text = await completeText(providerId, modelId, prompt);
  const json = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text;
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
