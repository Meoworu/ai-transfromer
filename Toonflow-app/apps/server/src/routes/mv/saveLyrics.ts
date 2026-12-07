import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("put", { projectId: z.uuid(), lyrics: z.string().max(20000), models: z.object({ textProviderId: z.string().optional(), textModelId: z.string().optional() }).optional() }, async req => ({ project: await service.saveLyrics(req.body.projectId, req.body.lyrics, req.body.models) }));
