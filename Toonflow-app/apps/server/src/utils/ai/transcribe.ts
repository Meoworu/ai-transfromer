import { readReference } from "@/utils/media/generation";
import { requireDirectModelAccess } from "@/utils/multiTenant/gateway";
import { readCurrentToonflowModels, resolveToonflowCapabilityModel, sendToonflowIntegrationRequest } from "@/utils/newApiAccount";

export async function transcribeAudio(
  cwd: string,
  audioPath: string,
  options: { modelId?: string; lang?: string; signal?: AbortSignal } = {},
) {
  requireDirectModelAccess();
  options.signal?.throwIfAborted();

  let targetModelId = options.modelId?.trim();
  if (!targetModelId) {
    const items = await readCurrentToonflowModels();
    const candidate = items?.find(item => item.capabilities.includes("speechToText"));
    if (!candidate) {
      throw Object.assign(new Error("当前账号暂无可用的远程语音转录模型"), { status: 404, code: "NO_REMOTE_STT_MODEL" });
    }
    targetModelId = candidate.model_id;
  }

  const { matched, userId } = await resolveToonflowCapabilityModel(targetModelId, ["speechToText"]);
  const audio = await readReference(cwd, { path: audioPath, mimeType: "audio/*" }, "audio", options.signal);
  options.signal?.throwIfAborted();

  if (matched.audio_protocol === "chat-multimodal-stt") {
    const format = audio.mimeType.split("/")[1]?.replace("mpeg", "mp3") || "wav";
    const response = await sendToonflowIntegrationRequest("/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: matched.model_id,
        stream: false,
        messages: [{
          role: "user",
          content: [
            { type: "input_audio", input_audio: { data: audio.data, format } },
            { type: "text", text: "请准确逐字转录这段音频中的全部语音内容，只输出转录后的纯文本，不要添加解释或前后缀。" },
          ],
        }],
      }),
      signal: options.signal,
      expectedUserId: userId,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw Object.assign(new Error(text.slice(0, 240) || `远程语音转录失败（HTTP ${response.status}）`), { status: response.status });
    }
    const payload = await response.json() as { choices?: { message?: { content?: string } }[] };
    return {
      text: (payload.choices?.[0]?.message?.content ?? "").trim(),
      modelId: matched.model_id,
    };
  }

  const extension = audio.mimeType.split("/")[1]?.replace("mpeg", "mp3") || "wav";
  const form = new FormData();
  form.append("model", matched.model_id);
  form.append("response_format", "json");
  if (options.lang) {
    const isoLang = options.lang.split("-")[0]?.trim().toLowerCase();
    if (isoLang) form.append("language", isoLang);
  }
  form.append(
    "file",
    new Blob([Buffer.from(audio.data, "base64")], { type: audio.mimeType }),
    `audio.${extension}`,
  );

  const response = await sendToonflowIntegrationRequest("/audio/transcriptions", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: form,
    signal: options.signal,
    expectedUserId: userId,
  });
  if (!response.ok) {
    let detail = "";
    try {
      const errJson = await response.json() as { error?: { message?: string } | string; message?: string };
      detail = (typeof errJson.error === "object" ? errJson.error?.message : errJson.error) || errJson.message || "";
    } catch {}
    throw Object.assign(new Error(detail || `远程语音转录失败（HTTP ${response.status}）`), { status: response.status });
  }
  const payload = await response.json() as { text?: string };
  return {
    text: (payload.text ?? "").trim(),
    modelId: matched.model_id,
  };
}
