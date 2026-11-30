import { onScopeDispose } from "vue";
import { isBrowserAudioAsrSupported, transcribeBrowserAudio, type BrowserAudioAsrOptions } from "@toonflow/asr";
import { useNodeFiles } from "./workspaceFiles";

export { createBrowserAsr, isBrowserAsrSupported, isBrowserAudioAsrSupported } from "@toonflow/asr";
export type { BrowserAsrState, BrowserAsrResult, BrowserAsrError, BrowserAsrOptions, BrowserAudioAsrOptions } from "@toonflow/asr";

export function useNodeAsr() {
  const files = useNodeFiles();
  const lifetime = new AbortController();
  onScopeDispose(() => lifetime.abort());

  return {
    async transcribe(path: string, options: BrowserAudioAsrOptions & { modelId?: string } = {}) {
      const signal = options.signal ? AbortSignal.any([lifetime.signal, options.signal]) : lifetime.signal;
      signal.throwIfAborted();
      const workspace = files.getWorkspaceFiles();
      const { directory } = await workspace.list();
      signal.throwIfAborted();

      let remoteError: Error | undefined;
      let canFallbackLocally = false;
      try {
        const response = await fetch("/api/ai/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-toonflow-workspace": "1" },
          body: JSON.stringify({ directory, path, modelId: options.modelId, lang: options.lang }),
          signal,
        });
        if (response.ok) {
          const result = await response.json() as { code?: number; data?: { text?: string; code?: string }; message?: string };
          if (result.code === 200 && typeof result.data?.text === "string") {
            return result.data.text;
          }
          canFallbackLocally = result.data?.code === "NO_REMOTE_STT_MODEL";
          remoteError = new Error(result.message || "远程语音转录返回了无效响应");
        } else {
          const result = await response.json().catch(() => undefined) as { data?: { code?: string }; message?: string } | undefined;
          canFallbackLocally = result?.data?.code === "NO_REMOTE_STT_MODEL";
          remoteError = new Error(result?.message || `远程语音转录失败（HTTP ${response.status}）`);
        }
      } catch (error) {
        if (signal.aborted) throw error;
        remoteError = error instanceof Error ? error : new Error(String(error));
      }

      if (!canFallbackLocally) throw remoteError || new Error("远程语音转录失败");
      if (!isBrowserAudioAsrSupported()) {
        throw new DOMException("当前浏览器暂不支持本地音频转文本，且暂无可用的远程语音转录模型。", "NotSupportedError");
      }
      const content = await workspace.read(path);
      signal.throwIfAborted();
      if (!content.byteLength || content.byteLength > 100 * 1024 * 1024) throw new Error("音频不能为空且不能超过 100 MB");
      const url = URL.createObjectURL(new Blob([content]));
      try {
        return await transcribeBrowserAudio(url, { ...options, signal });
      } finally {
        URL.revokeObjectURL(url);
      }
    },
  };
}
