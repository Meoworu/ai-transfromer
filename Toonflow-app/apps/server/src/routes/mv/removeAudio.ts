import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("delete", { projectId: z.uuid() }, async req => ({ project: await service.removeAudio(req.query.projectId as string) }), "query");
