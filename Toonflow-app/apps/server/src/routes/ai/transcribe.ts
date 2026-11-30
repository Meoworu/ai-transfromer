import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";
import { validationOptions } from "@/lib/i18n";

const inputSchema = z.object({
  directory: z.string().min(1).max(4096),
  path: z.string().min(1).max(4096),
  modelId: z.string().min(1).max(256).optional(),
  lang: z.string().min(1).max(64).optional(),
});

export default Router().post("/", validateFields(inputSchema.shape), async (req, res) => {
  const input = inputSchema.parse(req.body, validationOptions());
  const cwd = await u.workspace.resolveWorkspace(req, input.directory);
  const controller = new AbortController();
  const close = () => controller.abort();
  res.once("close", close);
  req.once("aborted", close);
  try {
    const result = await u.ai.transcribeAudio(cwd, input.path, {
      modelId: input.modelId,
      lang: input.lang,
      signal: controller.signal,
    });
    res.set("Cache-Control", "no-store").json(success(result));
  } finally {
    res.off("close", close);
    req.off("aborted", close);
  }
});
