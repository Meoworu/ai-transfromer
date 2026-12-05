import { Router } from "express";
import u from "@/utils";
import { success } from "@/lib/responseFormat";

export default Router().get("/", async (_req, res) => {
  const records = await u.assets.readImageCreationHistory();
  res.set("Cache-Control", "no-store").json(success({ records }));
});
