import type { AudioRequest, ImageRequest, MediaAsset, ProviderTaskData, VideoRequest } from "@toonflow/providers";
import { resolveToonflowCapabilityModel, sendToonflowIntegrationRequest } from "@/utils/newApiAccount";

function taskFailure(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status, code: "MEDIA_TASK_FAILED" });
}

async function readUpstreamError(response: Response, fallback: string) {
  const text = await response.text().catch(() => "");
  if (!text) return `${fallback}（HTTP ${response.status}）`;
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string; fail_reason?: string };
    if (typeof parsed.error === "object" && parsed.error?.message) return parsed.error.message;
    if (typeof parsed.error === "string" && parsed.error) return parsed.error;
    if (typeof parsed.message === "string" && parsed.message) return parsed.message;
    if (typeof parsed.fail_reason === "string" && parsed.fail_reason) return parsed.fail_reason;
  } catch {}
  return text.slice(0, 300);
}

function mapOpenAiImageSize(ratio?: string, size?: string) {
  if (size && /^\d+x\d+$/i.test(size.trim())) return size.trim();
  switch (ratio) {
    case "16:9":
    case "3:2":
    case "4:3":
      return "1536x1024";
    case "9:16":
    case "2:3":
    case "3:4":
      return "1024x1536";
    default:
      return "1024x1024";
  }
}

function mapVideoPixelSize(ratio?: string, resolution?: string) {
  const res = (resolution ?? "720p").toLowerCase();
  const longSide = res === "4k" ? 3840 : res === "1080p" ? 1920 : res === "360p" ? 640 : 1280;
  const shortSide = res === "4k" ? 2160 : res === "1080p" ? 1080 : res === "360p" ? 360 : 720;
  if (ratio === "9:16" || ratio === "3:4" || ratio === "2:3") return `${shortSide}x${longSide}`;
  if (ratio === "1:1") return `${shortSide}x${shortSide}`;
  return `${longSide}x${shortSide}`;
}

function extractInlineImageAssets(content: unknown): MediaAsset[] {
  const texts: string[] = [];
  if (typeof content === "string") texts.push(content);
  else if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part === "string") texts.push(part);
      else if (part && typeof part === "object") {
        const record = part as { type?: string; text?: string; image_url?: { url?: string } | string };
        if (typeof record.text === "string") texts.push(record.text);
        const imageUrl = typeof record.image_url === "string" ? record.image_url : record.image_url?.url;
        if (typeof imageUrl === "string") texts.push(`![image](${imageUrl})`);
      }
    }
  }
  const joined = texts.join("\n");
  const assets: MediaAsset[] = [];
  const dataUrlPattern = /data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)/g;
  for (const match of joined.matchAll(dataUrlPattern)) {
    const mimeType = match[1]!.toLowerCase();
    const data = match[2]!.replace(/\s+/g, "");
    if (data) assets.push({ type: "base64", mediaType: "image", mimeType, data });
  }
  if (!assets.length) {
    const httpUrlPattern = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g;
    for (const match of joined.matchAll(httpUrlPattern)) {
      assets.push({ type: "url", mediaType: "image", url: match[1]! });
    }
  }
  return assets;
}

async function pollAndDownloadNewApiVideo(
  remoteTaskId: string,
  expectedUserId: number,
  signal?: AbortSignal,
): Promise<MediaAsset[]> {
  const deadline = Date.now() + 15 * 60 * 1000;
  while (true) {
    signal?.throwIfAborted();
    if (Date.now() > deadline) throw new Error("视频生成等待超时，请点击复查任务继续获取结果");

    const statusResponse = await sendToonflowIntegrationRequest(`/videos/${encodeURIComponent(remoteTaskId)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
      expectedUserId,
    });
    if (!statusResponse.ok) {
      const message = await readUpstreamError(statusResponse, "查询视频任务状态失败");
      if (statusResponse.status >= 400 && statusResponse.status < 500 && statusResponse.status !== 429) {
        taskFailure(message, statusResponse.status);
      }
      throw new Error(message);
    }

    const payload = await statusResponse.json() as {
      status?: string;
      fail_reason?: string;
      error?: { message?: string } | string;
      data?: { status?: string; fail_reason?: string; error?: { message?: string } | string };
    };
    const task = payload.status ? payload : payload.data ?? payload;
    const status = String(task.status ?? "").toLowerCase();
    if (!status) throw new Error("New API 未返回视频任务状态，请复查任务获取结果");
    if (status === "failed" || status === "failure" || status === "cancelled" || status === "canceled") {
      const reason = (typeof task.error === "object" ? task.error?.message : task.error)
        || task.fail_reason
        || "视频生成失败";
      taskFailure(reason, 400);
    }
    if (status === "completed" || status === "success" || status === "succeeded") {
      break;
    }

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, 3000);
      const onAbort = () => {
        clearTimeout(timer);
        reject(signal?.reason ?? new Error("生成已取消"));
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  signal?.throwIfAborted();
  const contentResponse = await sendToonflowIntegrationRequest(`/videos/${encodeURIComponent(remoteTaskId)}/content`, {
    method: "GET",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
    expectedUserId,
  });
  if (!contentResponse.ok) {
    const message = await readUpstreamError(contentResponse, "下载生成视频失败");
    throw new Error(message);
  }
  const arrayBuffer = await contentResponse.arrayBuffer();
  const mimeType = (contentResponse.headers.get("content-type") ?? "video/mp4").split(";")[0]!.trim() || "video/mp4";
  return [{
    type: "binary",
    mediaType: "video",
    mimeType,
    data: new Uint8Array(arrayBuffer),
  }];
}

export function createNewApiMediaProvider(
  signal?: AbortSignal,
  saveTaskData?: (data: ProviderTaskData) => Promise<void>,
 ) {
  return {
    id: "newApi",
    label: "New API",
    config: {},
    rules: [],
    models: [],

    async generateImage(params: ImageRequest): Promise<MediaAsset[]> {
      signal?.throwIfAborted();
      const imageCount = params.images?.length ?? 0;
      const isGuidedInpaint = imageCount >= 2 && params.prompt.includes("对父节点提供的第一张原图片进行局部重绘");
      const requiredCap = isGuidedInpaint ? "imageInpainting" : imageCount > 0 ? "imageToImage" : "textToImage";
      const { matched, userId } = await resolveToonflowCapabilityModel(params.model, [requiredCap]);
      if (imageCount > 0 && typeof matched.max_reference_images === "number" && imageCount > matched.max_reference_images) {
        taskFailure(`所选模型最多支持 ${matched.max_reference_images} 张参考图`, 400);
      }

      if (matched.image_protocol === "gemini-native") {
        const content: Record<string, unknown>[] = [];
        for (const image of params.images ?? []) {
          if (image.type !== "base64") taskFailure("New API 图片编辑仅支持本地图片素材", 400);
          content.push({
            type: "image_url",
            image_url: { url: `data:${image.mimeType};base64,${image.data}` },
          });
        }
        content.push({ type: "text", text: params.prompt });

        const imageConfig: Record<string, string> = {};
        if (params.ratio) imageConfig.aspectRatio = params.ratio;
        if (params.size) imageConfig.imageSize = params.size;

        const response = await sendToonflowIntegrationRequest("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            model: matched.model_id,
            stream: false,
            messages: [{ role: "user", content }],
            ...(Object.keys(imageConfig).length ? { imageConfig } : {}),
          }),
          signal,
          expectedUserId: userId,
        });
        if (!response.ok) {
          const message = await readUpstreamError(response, "图片生成失败");
          taskFailure(message, response.status);
        }
        const payload = await response.json() as {
          choices?: { message?: { content?: unknown } }[];
        };
        const assets = extractInlineImageAssets(payload.choices?.[0]?.message?.content);
        if (!assets.length) taskFailure("模型未返回图片内容，请检查提示词或更换图片模型", 400);
        return assets;
      }

      let response: Response;
      if (imageCount > 0) {
        const form = new FormData();
        form.append("model", matched.model_id);
        form.append("prompt", params.prompt);
        form.append("size", mapOpenAiImageSize(params.ratio, params.size));
        const fieldName = (params.images?.length ?? 0) > 1 ? "image[]" : "image";
        for (const [index, image] of (params.images ?? []).entries()) {
          if (image.type !== "base64") taskFailure("New API 图片编辑仅支持本地图片素材", 400);
          const mimeType = image.mimeType || "image/png";
          const extension = mimeType.split("/")[1] || "png";
          const bytes = Buffer.from(image.data, "base64");
          form.append(fieldName, new Blob([bytes], { type: mimeType }), `reference_${index + 1}.${extension}`);
        }
        response = await sendToonflowIntegrationRequest("/images/edits", {
          method: "POST",
          headers: { Accept: "application/json" },
          body: form,
          signal,
          expectedUserId: userId,
        });
      } else {
        const isImagen = matched.model_id.toLowerCase().startsWith("imagen");
        response = await sendToonflowIntegrationRequest("/images/generations", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            model: matched.model_id,
            prompt: params.prompt,
            n: 1,
            size: isImagen ? (params.ratio || "1:1") : mapOpenAiImageSize(params.ratio, params.size),
            ...(isImagen && params.size ? { quality: params.size } : {}),
            response_format: "b64_json",
          }),
          signal,
          expectedUserId: userId,
        });
      }

      if (!response.ok) {
        const message = await readUpstreamError(response, "图片生成失败");
        taskFailure(message, response.status);
      }
      const payload = await response.json() as {
        data?: { b64_json?: string; url?: string; mime_type?: string }[];
      };
      const assets: MediaAsset[] = [];
      for (const entry of payload.data ?? []) {
        if (entry.b64_json) {
          assets.push({
            type: "base64",
            mediaType: "image",
            mimeType: entry.mime_type || "image/png",
            data: entry.b64_json,
          });
        } else if (entry.url) {
          assets.push({ type: "url", mediaType: "image", url: entry.url, mimeType: entry.mime_type });
        }
      }
      if (!assets.length) taskFailure("模型未返回有效的图片结果", 502);
      return assets;
    },

    async generateVideo(params: VideoRequest): Promise<MediaAsset[]> {
      signal?.throwIfAborted();
      if (params.videos?.length || params.audios?.length) {
        taskFailure("所选视频模型暂不支持视频或音频参考输入", 400);
      }
      const frames: { data: string; mimeType: string }[] = [];
      for (const frame of [params.firstFrame, params.lastFrame]) {
        if (!frame) continue;
        if (frame.type !== "base64") taskFailure("New API 视频参考帧仅支持本地图片素材", 400);
        if (!frame.mimeType) taskFailure("视频参考帧缺少图片格式", 400);
        frames.push(frame as { data: string; mimeType: string });
      }
      if (!frames.length && params.images?.length) {
        for (const image of params.images) {
          if (image.type !== "base64") taskFailure("New API 视频参考帧仅支持本地图片素材", 400);
          if (!image.mimeType) taskFailure("视频参考帧缺少图片格式", 400);
          frames.push(image as { data: string; mimeType: string });
        }
      }

      let requiredCap = "textToVideo";
      if (frames.length >= 2 || params.mode === "startEndRequired" || (params.firstFrame && params.lastFrame)) {
        taskFailure("当前 New API 视频渠道暂不支持同时传入首帧和尾帧", 400);
      } else if (frames.length === 1) {
        requiredCap = "imageToVideo";
      }

      const { matched, userId } = await resolveToonflowCapabilityModel(params.model, [requiredCap]);

      const body: Record<string, unknown> = {
        model: matched.model_id,
        prompt: params.prompt,
        size: mapVideoPixelSize(params.ratio, params.resolution),
      };
      if (typeof params.duration === "number" && params.duration > 0) {
        body.seconds = params.duration;
        body.duration = params.duration;
      }
      if (params.resolution) {
        body.resolution = params.resolution;
      }
      if (frames.length) {
        body.images = frames.map(item => `data:${item.mimeType};base64,${item.data}`);
      }
      body.metadata = {
        ...(params.resolution ? { resolution: params.resolution } : {}),
        ...(typeof params.generateAudio === "boolean" ? { generateAudio: params.generateAudio } : {}),
      };

      const submitResponse = await sendToonflowIntegrationRequest("/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        signal,
        expectedUserId: userId,
      });
      if (!submitResponse.ok) {
        const message = await readUpstreamError(submitResponse, "提交视频生成任务失败");
        taskFailure(message, submitResponse.status);
      }
      const submitPayload = await submitResponse.json() as { id?: string; task_id?: string };
      const remoteTaskId = (submitPayload.id || submitPayload.task_id || "").trim();
      if (!remoteTaskId) taskFailure("New API 未返回视频任务 ID", 502);

      await saveTaskData?.({
        kind: "newApiVideo",
        remoteTaskId,
        newApiUserId: userId,
      });

      return pollAndDownloadNewApiVideo(remoteTaskId, userId, signal);
    },

    async resumeTask(data: ProviderTaskData): Promise<MediaAsset[]> {
      const record = data as { kind?: unknown; remoteTaskId?: unknown; newApiUserId?: unknown };
      if (record.kind !== "newApiVideo" || typeof record.remoteTaskId !== "string" || !record.remoteTaskId.trim()
        || typeof record.newApiUserId !== "number") {
        taskFailure("无法恢复该 New API 媒体任务，任务凭据无效", 400);
      }
      return pollAndDownloadNewApiVideo(record.remoteTaskId, record.newApiUserId, signal);
    },

    async generateAudio(params: AudioRequest): Promise<MediaAsset[]> {
      signal?.throwIfAborted();
      if (params.images?.length || params.audios?.length) {
        taskFailure("当前语音朗读模型仅支持文本输入，请移除图片或音频参考", 400);
      }
      const { matched, userId } = await resolveToonflowCapabilityModel(params.model, ["textToSpeech"]);
      const rawFormat = (params.format || "mp3").toLowerCase();
      const format = rawFormat === "ogg_opus" ? "opus" : rawFormat;
      const otherVoice = typeof params.other?.voice === "string" ? params.other.voice.trim() : "";
      const voice = params.voice || otherVoice || matched.voices?.[0]?.voice || "alloy";
      const response = await sendToonflowIntegrationRequest("/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: matched.model_id,
          input: params.text,
          voice,
          response_format: format,
          ...(typeof params.speed === "number" ? { speed: params.speed } : {}),
        }),
        signal,
        expectedUserId: userId,
      });
      if (!response.ok) {
        const message = await readUpstreamError(response, "音频生成失败");
        taskFailure(message, response.status);
      }
      const arrayBuffer = await response.arrayBuffer();
      const formatMimeMap: Record<string, string> = {
        mp3: "audio/mpeg",
        wav: "audio/wav",
        opus: "audio/opus",
        aac: "audio/aac",
        flac: "audio/flac",
        pcm: "audio/pcm",
      };
      const headerMime = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      const mimeType = headerMime.startsWith("audio/") ? headerMime : (formatMimeMap[format] ?? "audio/mpeg");
      return [{
        type: "binary",
        mediaType: "audio",
        mimeType,
        data: new Uint8Array(arrayBuffer),
      }];
    },
  };
}
