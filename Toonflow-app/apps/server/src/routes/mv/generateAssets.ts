import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), providerId: z.string().min(1), modelId: z.string().min(1), mode: z.enum(["single", "pending", "failed", "selected"]), assetIds: z.array(z.uuid()).optional() }, req => service.generateAssets(req.body.projectId, req.body.providerId, req.body.modelId, req.body.mode, req.body.assetIds));
