import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeAtomic } from "@toonflow/file";
import type { MediaReference } from "@toonflow/tools-scaffold/runtime";
import { isAbsolute, join, resolve } from "node:path";
import { runBatch } from "../workflow/batchRunner";
import * as capabilities from "../workflow/capabilities";
import { updateStage } from "../workflow/engine";
import { mvWorkflow } from "./definition";
import * as store from "./store";
import type { CreativeDirection, DirectorVisualBible } from "../workflow/types";
import type { MvAssetCategory, MvAssetItem, MvProject, MvShotItem } from "./types";
import u from "@/utils";

const fail = (message: string) => Object.assign(new Error(message), { status: 400 });
function normalizeAssetCategory(raw: unknown): MvAssetCategory {
  const value = String(raw ?? "").trim().toLowerCase();
  if (value === "character" || value.includes("角色") || value.includes("人物")) return "character";
  if (value === "scene" || value.includes("场景") || value.includes("背景")) return "scene";
  return "prop";
}
function normalizeTargetFolder(folder: string): string {
  const cleaned = folder.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!cleaned || isAbsolute(cleaned) || cleaned.split("/").some(part => !part || part === "." || part === ".." || /[<>:"|?*\x00-\x1f]/.test(part))) {
    throw fail("目标文件夹路径无效");
  }
  return cleaned;
}
function rememberModel(project: MvProject, type: "text" | "image" | "video", providerId: string, modelId: string) {
  if (type === "text") { project.models.textProviderId = providerId; project.models.textModelId = modelId; }
  if (type === "image") { project.models.imageProviderId = providerId; project.models.imageModelId = modelId; }
  if (type === "video") { project.models.videoProviderId = providerId; project.models.videoModelId = modelId; }
}
export async function saveLyrics(id: string, lyrics: string, models?: { textProviderId?: string; textModelId?: string }) {
  if (!lyrics.trim() || lyrics.length > 20000) throw fail("歌词不能为空且不能超过 20000 字");
  const project = await store.getProject(id); project.lyrics = lyrics;
  if (models) project.models = { ...project.models, ...models };
  return store.writeProject(project, "lyrics");
}
function sanitizeDirection(input: CreativeDirection): CreativeDirection {
  return {
    mood: String(input.mood ?? "").trim().slice(0, 60),
    narrativeMode: input.narrativeMode,
    ...(input.directorNotes?.trim() ? { directorNotes: input.directorNotes.trim().slice(0, 1000) } : {}),
  };
}
function sanitizeBible(input: Partial<DirectorVisualBible>): DirectorVisualBible {
  return {
    themeAndArc: String(input.themeAndArc ?? "").trim().slice(0, 2000),
    colorAndLighting: String(input.colorAndLighting ?? "").trim().slice(0, 1000),
    worldSetting: String(input.worldSetting ?? "").trim().slice(0, 1000),
    coreMetaphors: String(input.coreMetaphors ?? "").trim().slice(0, 1000),
    cameraStrategy: String(input.cameraStrategy ?? "").trim().slice(0, 1000),
    updatedAt: Date.now(),
  };
}
function hasBibleContent(bible?: Partial<DirectorVisualBible>) {
  if (!bible) return false;
  return [bible.themeAndArc, bible.colorAndLighting, bible.worldSetting, bible.coreMetaphors, bible.cameraStrategy]
    .some(value => typeof value === "string" && value.trim().length > 0);
}
export async function rewriteScript(
  id: string,
  providerId: string,
  modelId: string,
  options?: { instruction?: string; mode?: "all" | "scriptOnly"; creativeDirection?: CreativeDirection; directorBible?: Partial<DirectorVisualBible> },
) {
  const project = await store.getProject(id);
  if (!project.lyrics.trim()) throw fail("请先保存原始歌词");
  const nextDirection = options?.creativeDirection ? sanitizeDirection(options.creativeDirection) : project.creativeDirection;
  const nextBible = options?.directorBible ? sanitizeBible(options.directorBible) : project.directorBible;
  const draft: MvProject = { ...project, ...(nextDirection ? { creativeDirection: nextDirection } : {}), ...(nextBible ? { directorBible: nextBible } : {}) };
  const mode = options?.mode ?? "all";
  if (mode === "scriptOnly") {
    if (!hasBibleContent(draft.directorBible)) throw fail("请先生成或填写导演视觉圣经");
    const script = await capabilities.adaptScript(draft, providerId, modelId, options?.instruction);
    project.creativeDirection = nextDirection;
    project.directorBible = nextBible;
    project.script = script;
  } else {
    const generated = await capabilities.generateDirectorBibleAndScript(draft, providerId, modelId, options?.instruction);
    project.creativeDirection = nextDirection;
    project.directorBible = generated.directorBible;
    project.script = generated.script;
  }
  rememberModel(project, "text", providerId, modelId);
  return store.writeProject(project, "script");
}
export async function saveScript(
  id: string,
  payload: { script?: string; creativeDirection?: CreativeDirection; directorBible?: Partial<DirectorVisualBible> },
) {
  if (payload.script === undefined && payload.creativeDirection === undefined && payload.directorBible === undefined) {
    throw fail("请提供要保存的剧本或导演视觉圣经内容");
  }
  if (payload.script !== undefined && !payload.script.trim() && payload.creativeDirection === undefined && payload.directorBible === undefined) {
    throw fail("剧本不能为空");
  }
  const project = await store.getProject(id);
  if (payload.creativeDirection !== undefined) project.creativeDirection = sanitizeDirection(payload.creativeDirection);
  if (payload.directorBible !== undefined) project.directorBible = sanitizeBible(payload.directorBible);
  if (payload.script !== undefined) project.script = payload.script;
  return store.writeProject(project, "script");
}
export async function extractAssets(id: string, providerId: string, modelId: string) {
  const project = await store.getProject(id); if (!project.script.trim()) throw fail("请先生成或保存剧本");
  const entries = await capabilities.extractAssets(project, providerId, modelId);
  project.assets = entries.map((item: any) => ({ id: randomUUID(), category: normalizeAssetCategory(item?.category), name: String(item?.name ?? "").trim() || "未命名资产", description: String(item?.description ?? "").trim(), status: "idle", updatedAt: Date.now() }));
  rememberModel(project, "text", providerId, modelId); return store.writeProject(project, "assets");
}
export async function saveAssets(id: string, assets: MvAssetItem[]) {
  if (assets.some(item => !["character", "scene", "prop"].includes(item.category) || !item.name.trim())) throw fail("资产分类或名称无效");
  const project = await store.getProject(id); project.assets = assets.map(item => ({ ...item, updatedAt: Date.now() })); return store.writeProject(project, "assets");
}
export async function generateAssets(id: string, providerId: string, modelId: string, mode: string, assetIds: string[] = []) {
  const project = await store.getProject(id);
  const selected = project.assets.filter(item => mode === "single" || mode === "selected" ? assetIds.includes(item.id) : mode === "failed" ? item.status === "failed" : item.status === "idle" || item.status === "failed");
  if (!selected.length) throw fail("没有待生成的资产");
  for (const item of selected) { item.status = "queued"; delete item.error; }
  rememberModel(project, "image", providerId, modelId); project.currentStage = "assets"; project.stages.assets.status = "running"; await store.writeProject(project);
  void runBatch(selected, 2, async item => {
    let target: MvAssetItem | undefined;
    await store.updateProject(id, current => { target = current.assets.find(asset => asset.id === item.id); if (target) { target.status = "running"; delete target.error; } });
    if (!target) return;
    try {
      const visualAnchor = capabilities.buildVisualBibleContext(project.directorBible, "visual");
      const prompt = `${project.style} 风格，${target.name}，${target.description}${visualAnchor ? `；${visualAnchor.replace(/\n/g, "；")}` : ""}`;
      const imagePath = await capabilities.generateAssetImage(store.getProjectDirectory(id), prompt, providerId, modelId, `assets/${target.id}.png`, { ratio: project.aspectRatio });
      await store.updateProject(id, current => {
        const done = current.assets.find(asset => asset.id === target!.id);
        if (!done) return;
        done.imagePath = imagePath; done.status = "completed"; done.updatedAt = Date.now();
      });
    } catch (error) {
      await store.updateProject(id, current => {
        const failed = current.assets.find(asset => asset.id === target!.id);
        if (!failed) return;
        failed.status = "failed"; failed.error = error instanceof Error ? error.message : String(error); failed.updatedAt = Date.now();
      }).catch(() => undefined);
    }
  }).then(() => store.updateProject(id, current => {
    const failed = current.assets.some(item => item.status === "failed");
    current.stages = updateStage(mvWorkflow, current.stages, "assets", failed ? "failed" : "completed") as MvProject["stages"];
  })).catch(error => {
    void store.updateProject(id, current => {
      current.stages = updateStage(mvWorkflow, current.stages, "assets", "failed", error instanceof Error ? error.message : String(error)) as MvProject["stages"];
    }).catch(() => undefined);
  });
  return { project, startedCount: selected.length };
}
export async function splitStoryboard(id: string, providerId: string, modelId: string, maxShotDuration = 10) {
  const project = await store.getProject(id); const values = await capabilities.splitStoryboard(project, providerId, modelId, maxShotDuration);
  project.shots = values.map((item: any, index: number) => ({ id: randomUUID(), order: index + 1, title: String(item.title ?? `镜头 ${index + 1}`), lyricExcerpt: item.lyricExcerpt, visualPrompt: String(item.visualPrompt ?? ""), motionPrompt: String(item.motionPrompt ?? ""), durationSeconds: Math.max(1, Math.min(10, Number(item.durationSeconds) || 5)), assetIds: Array.isArray(item.assetIds) ? item.assetIds : [], keyframeStatus: "idle", videoStatus: "idle", updatedAt: Date.now() }));
  rememberModel(project, "text", providerId, modelId); return store.writeProject(project, "video");
}
export async function saveStoryboard(id: string, shots: MvShotItem[]) {
  if (shots.some(item => item.durationSeconds < 1 || item.durationSeconds > 10 || !item.visualPrompt.trim())) throw fail("分镜必须有画面描述，时长需为 1 到 10 秒");
  const project = await store.getProject(id); project.shots = shots.map((item, index) => ({ ...item, order: index + 1, updatedAt: Date.now() })); return store.writeProject(project, "video");
}
export async function generateShotItems(id: string, providerId: string, modelId: string, mode: string, shotIds: string[] = [], kind: "keyframe" | "video") {
  const project = await store.getProject(id);
  const selected = project.shots.filter(item => (mode === "single" || mode === "selected" ? shotIds.includes(item.id) : mode === "failed" ? item[`${kind}Status`] === "failed" : item[`${kind}Status`] === "idle" || item[`${kind}Status`] === "failed") && (kind === "keyframe" || item.keyframeStatus === "completed" && !!item.keyframePath));
  if (!selected.length) throw fail(kind === "video" ? "请先生成分镜首帧图" : "没有待生成分镜");
  for (const item of selected) { item[`${kind}Status`] = "queued"; delete item[`${kind}Error`]; }
  rememberModel(project, kind === "video" ? "video" : "image", providerId, modelId); project.currentStage = "video"; project.stages.video.status = "running"; await store.writeProject(project);
  void runBatch(selected, 2, async item => {
    let target: MvShotItem | undefined;
    let referenceAssets: MvAssetItem[] = [];
    await store.updateProject(id, current => {
      target = current.shots.find(shot => shot.id === item.id);
      if (target) {
        target[`${kind}Status`] = "running"; delete target[`${kind}Error`];
        referenceAssets = current.assets.filter(asset => target!.assetIds.includes(asset.id) && asset.status === "completed" && !!asset.imagePath);
      }
    });
    if (!target) return;
    try {
      const directory = store.getProjectDirectory(id);
      if (kind === "keyframe") {
        const path = `keyframes/${target.id}.png`;
        await mkdir(join(directory, "keyframes"), { recursive: true });
        const assetContext = referenceAssets.length ? `；参考资产：${referenceAssets.map(asset => `${asset.name}(${asset.description})`).join("，")}` : "";
        const visualAnchor = capabilities.buildVisualBibleContext(project.directorBible, "visual");
        const prompt = `${project.style} 风格，${target.visualPrompt}${assetContext}${visualAnchor ? `；${visualAnchor.replace(/\n/g, "；")}` : ""}`;
        const references: MediaReference[] = referenceAssets.map(asset => ({ path: asset.imagePath!, mimeType: capabilities.detectMediaMimeType(asset.imagePath!) }));
        const keyframePath = await capabilities.generateShotKeyframe(directory, prompt, providerId, modelId, path, { ratio: project.aspectRatio, images: references });
        await store.updateProject(id, current => {
          const shot = current.shots.find(row => row.id === target!.id);
          if (!shot) return;
          shot.keyframePath = keyframePath; shot.keyframeStatus = "completed"; shot.updatedAt = Date.now();
        });
      } else {
        const path = `videos/${target.id}.mp4`;
        await mkdir(join(directory, "videos"), { recursive: true });
        const motionAnchor = capabilities.buildVisualBibleContext(project.directorBible, "motion");
        const motionPrompt = `${target.motionPrompt || target.visualPrompt}${motionAnchor ? `；${motionAnchor.replace(/\n/g, "；")}` : ""}`;
        const videoPath = await capabilities.generateShotVideo(directory, motionPrompt, target.keyframePath!, providerId, modelId, path, target.durationSeconds, { ratio: project.aspectRatio, resolution: project.resolution });
        await store.updateProject(id, current => {
          const shot = current.shots.find(row => row.id === target!.id);
          if (!shot) return;
          shot.videoPath = videoPath; shot.videoStatus = "completed"; shot.updatedAt = Date.now();
        });
      }
    } catch (error) {
      await store.updateProject(id, current => {
        const shot = current.shots.find(row => row.id === target!.id);
        if (!shot) return;
        shot[`${kind}Status`] = "failed"; shot[`${kind}Error`] = error instanceof Error ? error.message : String(error); shot.updatedAt = Date.now();
      }).catch(() => undefined);
    }
  }).then(() => store.updateProject(id, current => {
    const failed = current.shots.some(item => item[`${kind}Status`] === "failed");
    if (failed) current.stages = updateStage(mvWorkflow, current.stages, "video", "failed") as MvProject["stages"];
    else if (current.shots.length && current.shots.every(item => item.videoStatus === "completed")) current.stages = updateStage(mvWorkflow, current.stages, "video", "completed") as MvProject["stages"];
    else current.stages.video.status = "idle";
  })).catch(error => {
    void store.updateProject(id, current => {
      current.stages = updateStage(mvWorkflow, current.stages, "video", "failed", error instanceof Error ? error.message : String(error)) as MvProject["stages"];
    }).catch(() => undefined);
  });
  return { project, startedCount: selected.length };
}
export async function uploadAudio(id: string, fileName: string, mimeType: string, base64: string) {
  const bytes = Buffer.from(base64, "base64"); if (!mimeType.startsWith("audio/") || bytes.byteLength > 50 * 1024 * 1024) throw fail("仅支持 50 MB 以内的音频文件");
  const project = await store.getProject(id);
  const oldAudioPath = project.audio?.relativePath;
  const directory = store.getProjectDirectory(id);
  const path = `audio/${randomUUID()}-${fileName.replace(/[^\p{L}\p{N}._-]/gu, "_")}`; await mkdir(join(directory, "audio"), { recursive: true }); await writeAtomic(join(directory, path), bytes);
  const durationSeconds = await probeAudioDuration(directory, path);
  project.audio = { fileName, relativePath: path, mimeType, sizeBytes: bytes.byteLength, ...(durationSeconds ? { durationSeconds } : {}), uploadedAt: Date.now() };
  const saved = await store.writeProject(project);
  if (oldAudioPath) {
    await store.resolveMediaPath(id, oldAudioPath).then(audio => unlink(audio.path)).catch(() => undefined);
  }
  return saved;
}
async function probeAudioDuration(projectDir: string, relativePath: string): Promise<number | undefined> {
  try {
    const ffmpeg = await u.ffmpeg.createWorkspaceFfmpeg(projectDir);
    return await new Promise<number | undefined>(resolve => {
      ffmpeg.ffprobe(relativePath, (error: unknown, metadata?: { format?: { duration?: number } }) => {
        if (error) { resolve(undefined); return; }
        const duration = Number(metadata?.format?.duration);
        resolve(Number.isFinite(duration) && duration > 0 ? Math.round(duration * 100) / 100 : undefined);
      });
    });
  } catch {
    return undefined;
  }
}
export async function removeAudio(id: string) {
  const project = await store.getProject(id);
  if (project.audio) {
    await store.resolveMediaPath(id, project.audio.relativePath).then(audio => unlink(audio.path)).catch(() => undefined);
  }
  delete project.audio;
  return store.writeProject(project);
}
export async function saveAssetToLibrary(id: string, assetId: string, targetFolder = "mvAssets") {
  const folder = normalizeTargetFolder(targetFolder);
  const project = await store.getProject(id); const asset = project.assets.find(item => item.id === assetId);
  if (!asset?.imagePath || asset.status !== "completed") throw fail("请先生成资产图片");
  const media = await store.resolveMediaPath(id, asset.imagePath);
  const content = await readFile(media.path);
  const assetsRoot = await u.assets.getAssetsDirectory();
  const targetDir = resolve(assetsRoot, folder, id);
  await mkdir(targetDir, { recursive: true });
  const relativePath = `${folder}/${id}/${asset.id}.png`;
  await writeAtomic(join(assetsRoot, relativePath), content);
  asset.globalAssetPath = relativePath;
  await store.writeProject(project);
  return { project, globalAssetPath: relativePath };
}
export async function importAssetFromLibrary(id: string, globalAssetPath: string, category: MvAssetItem["category"], name: string, description = "") {
  const source = await u.assets.readAssetFile(globalAssetPath); const project = await store.getProject(id);
  const asset: MvAssetItem = { id: randomUUID(), category, name, description, imagePath: `assets/${randomUUID()}.png`, status: "completed", globalAssetPath: source.path, updatedAt: Date.now() };
  await mkdir(join(store.getProjectDirectory(id), "assets"), { recursive: true }); await writeAtomic(join(store.getProjectDirectory(id), asset.imagePath!), source.content);
  project.assets.push(asset); await store.writeProject(project); return { project, asset };
}
export async function assembleMv(id: string, allowPartial = false) {
  const project = await store.getProject(id);
  if (["running", "queued"].includes(project.assemble.status)) throw Object.assign(new Error("MV 正在合成，请稍候"), { status: 409 });
  const ready = [...project.shots]
    .filter(item => item.videoStatus === "completed" && item.videoPath)
    .sort((left, right) => left.order - right.order);
  const missing = project.shots.length - ready.length;
  if (!ready.length) throw fail("至少需要一个已生成的视频分镜");
  if (missing && !allowPartial) throw fail(`还有 ${missing} 个分镜未就绪，请确认后选择仅合成已就绪分镜`);
  project.assemble = { ...project.assemble, status: "running", progress: 5, error: undefined, shotCount: ready.length, hasAudioTrack: !!project.audio, updatedAt: Date.now() };
  await store.writeProject(project);
  void (async () => {
    try {
      const output = await capabilities.assembleVideo(store.getProjectDirectory(id), project, ready.map(item => item.videoPath!), project.audio?.relativePath, progress => {
        void store.updateProject(id, current => { current.assemble.progress = progress; current.assemble.updatedAt = Date.now(); }).catch(() => undefined);
      });
      await store.updateProject(id, current => { current.assemble = { ...current.assemble, status: "completed", progress: 100, videoPath: output, updatedAt: Date.now() }; }, "assemble");
    } catch (error) {
      await store.updateProject(id, current => { current.assemble = { ...current.assemble, status: "failed", error: error instanceof Error ? error.message : String(error), updatedAt: Date.now() }; }).catch(() => undefined);
    }
  })();
  return project;
}
