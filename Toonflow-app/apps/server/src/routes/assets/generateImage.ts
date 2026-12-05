import { Router } from "express";
import { z } from "zod";
import { success, error, errorFromCause } from "@/lib/responseFormat";
import { translateMessage, validationOptions } from "@/lib/i18n";
import u from "@/utils";

const modelLabelSchema = z.string().max(200).optional();

export default Router().post("/", async (req, res) => {
  const rawBody = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body as Record<string, unknown> : {};
  const { modelLabel, ...request } = rawBody;
  const parsedLabel = modelLabelSchema.safeParse(modelLabel, validationOptions());
  const parsed = u.mediaSchemas.imageGenerationSchema.safeParse(request, validationOptions());
  if (!parsedLabel.success || !parsed.success) {
    const issues = [
      ...(parsedLabel.success ? [] : parsedLabel.error.issues),
      ...(parsed.success ? [] : parsed.error.issues),
    ].map(issue => ({ ...issue, message: translateMessage(issue.message) }));
    res.status(400).json(error("参数错误", issues, 400));
    return;
  }
  if (req.aborted || res.destroyed) return;
  const owner = u.multiTenant.requestIdentity(req);
  const controller = new AbortController();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const close = () => { clearInterval(heartbeat); controller.abort(); };
  res.once("close", close);
  req.once("aborted", close);
  req.socket.once("close", close);
  try {
    res.set({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    heartbeat = setInterval(() => { if (!res.destroyed && !res.writableEnded && !res.writableNeedDrain) res.write("\n"); }, 20000);
    const record = await u.assets.generateGlobalImage(parsed.data, parsedLabel.data ?? "", controller.signal, owner);
    if (!res.destroyed) res.write(JSON.stringify(success({ record })));
  } catch (err) {
    if (!res.destroyed) {
      const failure = errorFromCause(err);
      if (res.headersSent) res.write(JSON.stringify(failure));
      else res.status(failure.code).json(failure);
    }
  } finally {
    clearInterval(heartbeat);
    res.off("close", close);
    req.off("aborted", close);
    req.socket.off("close", close);
    res.end();
  }
});
