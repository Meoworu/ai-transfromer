import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), globalAssetPath: z.string().min(1).max(2048), category: z.enum(["character", "scene", "prop"]), name: z.string().min(1).max(200), description: z.string().max(5000).optional() }, req => service.importAssetFromLibrary(req.body.projectId, req.body.globalAssetPath, req.body.category, req.body.name, req.body.description));
