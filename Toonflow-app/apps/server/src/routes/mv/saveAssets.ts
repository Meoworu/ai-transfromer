import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
const asset = z.object({ id: z.uuid(), category: z.enum(["character", "scene", "prop"]), name: z.string().min(1).max(200), description: z.string().max(5000), imagePath: z.string().optional(), status: z.enum(["idle", "queued", "running", "completed", "failed"]), error: z.string().optional(), globalAssetPath: z.string().optional(), updatedAt: z.number() });
export default mvRoute("put", { projectId: z.uuid(), assets: z.array(asset).max(500) }, async req => ({ project: await service.saveAssets(req.body.projectId, req.body.assets) }));
