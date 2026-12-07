import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), allowPartial: z.boolean().optional() }, async req => ({ project: await service.assembleMv(req.body.projectId, req.body.allowPartial) }));
