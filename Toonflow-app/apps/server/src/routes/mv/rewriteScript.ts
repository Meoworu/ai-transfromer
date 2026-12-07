import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), providerId: z.string().min(1), modelId: z.string().min(1), instruction: z.string().max(5000).optional() }, async req => ({ project: await service.rewriteScript(req.body.projectId, req.body.providerId, req.body.modelId, req.body.instruction) }));
