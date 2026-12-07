import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("put", { projectId: z.uuid(), script: z.string().min(1).max(100000) }, async req => ({ project: await service.saveScript(req.body.projectId, req.body.script) }));
