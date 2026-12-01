export type CatalogAccountStatus = "ok" | "signedOut" | "error";
type ModelType = "language" | "media";
type CatalogEntry = { models?: unknown[]; pending?: Promise<unknown[]>; expires: number; notice?: string; accountStatus?: CatalogAccountStatus };
type CatalogState = { entries: Map<ModelType, CatalogEntry>; listeners: Set<(type: ModelType) => void> };

const catalogKey = Symbol.for("toonflow.modelCatalog.v1");
const catalogHost = globalThis as typeof globalThis & { [catalogKey]?: CatalogState };
const catalogLifetime = 30000;
// ACT: 独立节点 UMD 与宿主共用一份目录；只在读取、重新激活页面时检查有效期，不后台轮询。
const catalog = catalogHost[catalogKey] ??= createCatalog();

function createCatalog(): CatalogState {
  const state: CatalogState = { entries: new Map(), listeners: new Set() };
  if (typeof window !== "undefined") {
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      for (const [type, entry] of state.entries) {
        if (!entry.pending && entry.expires <= Date.now()) void readNodeModels(type).catch(() => {});
      }
    };
    const invalidate = (event: Event) => {
      if (event.type === "toonflow:plugin-installed" && (event as CustomEvent<{ type?: string }>).detail?.type !== "provider") return;
      invalidateNodeModels("language");
      invalidateNodeModels("media");
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("toonflow:provider-config-changed", invalidate);
    window.addEventListener("toonflow:plugin-installed", invalidate);
  }
  return state;
}

function announce(type: ModelType) {
  for (const listener of catalog.listeners) listener(type);
}

export function subscribeNodeModels(listener: (type: ModelType) => void) {
  catalog.listeners.add(listener);
  return () => { catalog.listeners.delete(listener); };
}

export function invalidateNodeModels(type: ModelType) {
  catalog.entries.delete(type);
  announce(type);
}

export function readNodeModelsNotice(type: ModelType) {
  return catalog.entries.get(type)?.notice ?? "";
}

export function readNodeModelsAccountStatus(type: ModelType) {
  return catalog.entries.get(type)?.accountStatus;
}

export async function readNodeModels<T>(type: ModelType, signal?: AbortSignal, fresh = false): Promise<T[]> {
  signal?.throwIfAborted();
  let entry = catalog.entries.get(type);
  if (!entry || !entry.pending && (fresh || entry.expires <= Date.now())) {
    const previous = entry?.models;
    const previousNotice = entry?.notice;
    const previousStatus = entry?.accountStatus;
    const expired = !!entry && entry.expires <= Date.now();
    const next: CatalogEntry = { models: previous, expires: Infinity, notice: previousNotice, accountStatus: previousStatus };
    catalog.entries.set(type, next);
    next.pending = fetch(type === "language" ? "/api/ai/models" : "/api/ai/media/models", {
      cache: "no-store", headers: { "x-toonflow-workspace": "1" }, signal: AbortSignal.timeout(15000),
    }).then(async response => {
      const result = await response.json();
      if (!response.ok || result.code !== 200 || !Array.isArray(result.data)) throw new Error(result.message || "读取模型失败，请稍后重试");
      const status = result.newApi?.status;
      next.accountStatus = status === "ok" || status === "signedOut" || status === "error" ? status : undefined;
      next.notice = next.accountStatus === "error" && typeof result.newApi.message === "string" ? result.newApi.message : undefined;
      // New API 账号只展示中转模型；无此状态标记的多租户目录由网关授权。
      return next.accountStatus
        ? result.data.filter((model: { providerId?: string } | null) => model?.providerId === "newApi") as unknown[]
        : result.data as unknown[];
    }).then(models => {
      next.models = models;
      next.pending = undefined;
      next.expires = Date.now() + catalogLifetime;
      const statusChanged = next.accountStatus !== previousStatus && (previous !== undefined || next.accountStatus === "signedOut");
      if (catalog.entries.get(type) === next
        && ((previous && (expired || JSON.stringify(previous) !== JSON.stringify(models))) || next.notice !== previousNotice || statusChanged)) announce(type);
      return models;
    }).catch(cause => {
      if (catalog.entries.get(type) === next) {
        if (previous) { next.pending = undefined; next.expires = 0; }
        else catalog.entries.delete(type);
      }
      throw cause;
    });
    entry = next;
  }
  const waiting = entry;
  let abort = () => {};
  try {
    const result = waiting.pending ?? Promise.resolve(waiting.models ?? []);
    const models = signal ? await Promise.race([result, new Promise<never>((_resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
    })]) : await result;
    signal?.throwIfAborted();
    return catalog.entries.get(type) === waiting ? models as T[] : readNodeModels(type, signal, fresh);
  } finally { signal?.removeEventListener("abort", abort); }
}
