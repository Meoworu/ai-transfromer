import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

export default Router().post("/", validateFields({
  id: z.string().min(1).max(128).optional(),
}), async (req, res) => {
  await u.assets.removeImageCreationRecord(req.body.id);
  res.json(success());
});
