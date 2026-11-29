import { Router } from "express";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().get("/", async (_req, res) => {
  const { models, newApi } = await u.ai.listAiModelsWithStatus();
  res.set("Cache-Control", "no-store").json({ ...success(models), ...(newApi ? { newApi } : {}) });
});
