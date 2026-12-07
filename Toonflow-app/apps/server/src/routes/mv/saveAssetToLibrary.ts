import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), assetId: z.uuid(), targetFolder: z.string().max(512).optional() }, req => service.saveAssetToLibrary(req.body.projectId, req.body.assetId, req.body.targetFolder));
