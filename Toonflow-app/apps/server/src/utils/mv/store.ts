import { randomUUID } from "node:crypto";
import { dirname, join, relative, resolve, sep } from "node:path";
import { lstat, mkdir, readFile, realpath, rm, stat, writeAtomic } from "@toonflow/file";
import conf from "@/utils/conf";
import { isWithin, lockWorkspaceFiles, resolveWorkspacePath } from "@/utils/workspace/files";
import { createStageStates, updateStage } from "../workflow/engine";
import { mvWorkflow } from "./definition";
import type { MvProject, MvProjectSummary, MvStageId } from "./types";

const rootPath = () => join(dirname(conf.path), "workflows", "mv");
const indexPath = () => join(rootPath(), "index.json");
const projectPath = (id: string) => join(rootPath(), id, "project.json");
const recoveredProjects = new Set<string>();
let writeQueue = Promise.resolve();
function serialize<T>(operation: () => Promise<T>) {
  const result = writeQueue.then(operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}
export const getProjectDirectory = (id: string) => join(rootPath(), id);
async function ensureRoot() { await mkdir(rootPath(), { recursive: true }); }
async function readIndex(): Promise<MvProjectSummary[]> {
  await ensureRoot();
  try { return JSON.parse(await readFile(indexPath(), "utf8")) as MvProjectSummary[]; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
}
async function writeIndex(items: MvProjectSummary[]) { await writeAtomic(indexPath(), JSON.stringify(items, null, 2)); }
export async function listProjects() { return (await readIndex()).sort((a, b) => b.updatedAt - a.updatedAt); }
export async function getProject(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw Object.assign(new Error("项目不存在"), { status: 404 });
  const path = projectPath(id);
  const project = JSON.parse(await readFile(path, "utf8")) as MvProject;
  if (!recoveredProjects.has(id)) {
    let changed = false;
    for (const key of Object.keys(project.stages) as MvStageId[]) if (project.stages[key]!.status === "running") { project.stages[key]!.status = "failed"; project.stages[key]!.error = "服务重启前任务中断，可重试"; changed = true; }
    project.assets.forEach(item => { if (["running", "queued"].includes(item.status)) { item.status = "failed"; item.error = "服务重启前任务中断，可重试"; changed = true; } });
    project.shots.forEach(item => { for (const key of ["keyframe", "video"] as const) if (["running", "queued"].includes(item[`${key}Status`])) { item[`${key}Status`] = "failed"; item[`${key}Error`] = "服务重启前任务中断，可重试"; changed = true; } });
    if (project.assemble.status === "running" || project.assemble.status === "queued") { project.assemble.status = "failed"; project.assemble.error = "服务重启前任务中断，可重试"; changed = true; }
    recoveredProjects.add(id);
    if (changed) await writeProject(project);
  }
  return project;
}
async function persistProject(project: MvProject, changedStage?: MvStageId) {
  const release = lockWorkspaceFiles([indexPath(), projectPath(project.id)]);
  try {
    if (changedStage) project.stages = updateStage(mvWorkflow, project.stages, changedStage, "completed") as MvProject["stages"];
    if (changedStage) project.currentStage = changedStage;
    project.updatedAt = Date.now();
    project.coverPath = project.assets.find(item => item.status === "completed" && item.imagePath)?.imagePath
      ?? project.shots.find(item => item.keyframeStatus === "completed" && item.keyframePath)?.keyframePath
      ?? project.coverPath;
    project.stageStatuses = Object.fromEntries(Object.entries(project.stages).map(([id, state]) => [id, state.status])) as MvProject["stageStatuses"];
    const index = await readIndex();
    const { id, workflowType, songName, style, aspectRatio, resolution, durationSeconds, currentStage, stageStatuses, coverPath, createdAt, updatedAt } = project;
    const summary: MvProjectSummary = { id, workflowType, songName, style, aspectRatio, resolution, durationSeconds, currentStage, stageStatuses, ...(coverPath ? { coverPath } : {}), createdAt, updatedAt };
    await mkdir(join(rootPath(), project.id), { recursive: true });
    await writeAtomic(projectPath(project.id), JSON.stringify(project, null, 2));
    await writeIndex([summary, ...index.filter(item => item.id !== project.id)]);
    return project;
  } finally { release(); }
}
export function writeProject(project: MvProject, changedStage?: MvStageId) { return serialize(() => persistProject(project, changedStage)); }
export function updateProject(id: string, update: (project: MvProject) => void, changedStage?: MvStageId) {
  return serialize(async () => {
    const project = JSON.parse(await readFile(projectPath(id), "utf8")) as MvProject;
    update(project);
    return persistProject(project, changedStage);
  });
}
export async function createProject(input: Pick<MvProjectSummary, "songName" | "style" | "aspectRatio" | "resolution" | "durationSeconds">) {
  const now = Date.now();
  const stages = createStageStates(mvWorkflow) as MvProject["stages"];
  const project: MvProject = { id: randomUUID(), workflowType: "mv", ...input, currentStage: "lyrics", stageStatuses: { lyrics: "idle", script: "idle", assets: "idle", video: "idle", assemble: "idle" }, stages, models: {}, lyrics: "", script: "", assets: [], shots: [], assemble: { status: "idle", progress: 0, hasAudioTrack: false, shotCount: 0 }, createdAt: now, updatedAt: now };
  recoveredProjects.add(project.id);
  return writeProject(project);
}
export async function removeProject(id: string) {
  const projectDir = resolve(rootPath(), id);
  if (!isWithin(resolve(rootPath()), projectDir) || projectDir === resolve(rootPath())) throw Object.assign(new Error("项目路径无效"), { status: 400 });
  const release = lockWorkspaceFiles([indexPath(), projectDir]);
  try {
    const index = await readIndex();
    if (!index.some(item => item.id === id)) throw Object.assign(new Error("项目不存在"), { status: 404 });
    await rm(projectDir, { recursive: true });
    await writeIndex(index.filter(item => item.id !== id));
  } finally { release(); }
}
export async function resolveMediaPath(id: string, path: string) {
  const project = await getProject(id);
  if (!path || path.split(/[\\/]/).some(part => part === "..")) throw Object.assign(new Error("媒体路径无效"), { status: 400 });
  const base = await realpath(join(rootPath(), project.id));
  const resolved = await resolveWorkspacePath(base, path);
  const info = await lstat(resolved.path);
  if (!info.isFile() || !isWithin(base, await realpath(resolved.path))) throw Object.assign(new Error("找不到媒体文件"), { status: 404 });
  return { path: resolved.path, size: (await stat(resolved.path)).size, relativePath: relative(base, resolved.path).split(sep).join("/") };
}
