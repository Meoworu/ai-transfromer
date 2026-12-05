import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeAtomic } from "@toonflow/file";
import type { AuthIdentity } from "@toonflow/multi-tenant-auth";
import { join } from "node:path";
import type { MediaGenerationRequest } from "@toonflow/tools-scaffold/runtime";
import { generateMedia } from "@/utils/media/generation";
import * as mediaTasks from "@/utils/media/tasks";
import { modelGateway } from "@/utils/multiTenant";
import { lockWorkspaceFiles } from "@/utils/workspace/files";
import { getAssetsDirectory } from "./index";

export type ImageCreationRecord = {
  id: string;
  prompt: string;
  model: string;
  modelLabel: string;
  ratio: string;
  size: string;
  referenceCount: number;
  images: { path: string; mimeType: string }[];
  createdAt: number;
};

const imageCreationDirectory = "imageCreation";
const imageRefsDirectory = "imageCreation/refs";
const historyRelativePath = "imageCreation/history.json";
const maxHistoryRecords = 100;

async function ensureImageCreationDirectory() {
  const root = await getAssetsDirectory();
  await mkdir(join(root, imageCreationDirectory), { recursive: true });
  await mkdir(join(root, imageRefsDirectory), { recursive: true });
  return root;
}

function isValidRecord(value: unknown): value is ImageCreationRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ImageCreationRecord>;
  return typeof item.id === "string"
    && typeof item.prompt === "string"
    && typeof item.model === "string"
    && typeof item.modelLabel === "string"
    && typeof item.ratio === "string"
    && typeof item.size === "string"
    && typeof item.referenceCount === "number"
    && Array.isArray(item.images)
    && typeof item.createdAt === "number";
}

async function readHistoryFile(historyPath: string): Promise<ImageCreationRecord[]> {
  try {
    const raw = await readFile(historyPath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecord).sort((left, right) => right.createdAt - left.createdAt);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function readImageCreationHistory(): Promise<ImageCreationRecord[]> {
  const root = await ensureImageCreationDirectory();
  const historyPath = join(root, historyRelativePath);
  const records = await readHistoryFile(historyPath);
  const verified: ImageCreationRecord[] = [];
  for (const record of records) {
    const existingImages: { path: string; mimeType: string }[] = [];
    for (const image of record.images) {
      if (typeof image?.path !== "string" || typeof image?.mimeType !== "string") continue;
      try {
        const info = await stat(join(root, image.path));
        if (info.isFile()) existingImages.push(image);
      } catch {
        // 忽略已被用户从素材库删除的图片文件
      }
    }
    if (existingImages.length) {
      verified.push({ ...record, images: existingImages });
    }
  }
  return verified;
}

async function writeImageCreationHistory(historyPath: string, records: ImageCreationRecord[]) {
  await writeAtomic(historyPath, JSON.stringify(records.slice(0, maxHistoryRecords), null, 2));
}

export async function appendImageCreationRecord(record: ImageCreationRecord): Promise<ImageCreationRecord> {
  const root = await ensureImageCreationDirectory();
  const historyPath = join(root, historyRelativePath);
  const release = lockWorkspaceFiles([historyPath]);
  try {
    const current = await readHistoryFile(historyPath);
    await writeImageCreationHistory(historyPath, [record, ...current]);
    return record;
  } finally {
    release();
  }
}

export async function removeImageCreationRecord(id?: string): Promise<void> {
  const root = await ensureImageCreationDirectory();
  const historyPath = join(root, historyRelativePath);
  const release = lockWorkspaceFiles([historyPath]);
  try {
    if (!id) {
      await writeImageCreationHistory(historyPath, []);
      return;
    }
    const current = await readHistoryFile(historyPath);
    await writeImageCreationHistory(historyPath, current.filter(item => item.id !== id));
  } finally {
    release();
  }
}

export async function generateGlobalImage(
  request: Omit<MediaGenerationRequest, "outputDirectory">,
  modelLabel: string,
  signal?: AbortSignal,
  owner?: AuthIdentity,
): Promise<ImageCreationRecord> {
  const root = await ensureImageCreationDirectory();
  const fullRequest: MediaGenerationRequest = {
    ...request,
    outputDirectory: imageCreationDirectory,
  };
  let generated: Awaited<ReturnType<typeof generateMedia>>;
  if (modelGateway.enabled()) {
    const taskId = randomUUID();
    await mediaTasks.start(root, taskId, "image", fullRequest, {}, owner);
    if (signal?.aborted) {
      await mediaTasks.cancel(root, [taskId], owner);
      signal.throwIfAborted();
    }
    generated = await mediaTasks.wait(root, taskId, owner, signal);
  } else {
    generated = await generateMedia(root, "image", fullRequest, signal);
  }
  const record: ImageCreationRecord = {
    id: randomUUID(),
    prompt: request.prompt,
    model: JSON.stringify([request.providerId, request.modelId]),
    modelLabel: modelLabel.trim() || request.modelId,
    ratio: request.ratio || "16:9",
    size: request.size || "2K",
    referenceCount: request.images?.length ?? 0,
    images: generated.map(item => ({ path: item.path, mimeType: item.mimeType })),
    createdAt: Date.now(),
  };
  return appendImageCreationRecord(record);
}
