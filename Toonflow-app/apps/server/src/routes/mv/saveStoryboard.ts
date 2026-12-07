import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
const shot = z.object({ id: z.uuid(), order: z.number().int().min(1), title: z.string().min(1).max(200), lyricExcerpt: z.string().optional(), visualPrompt: z.string().min(1).max(5000), motionPrompt: z.string().max(5000), durationSeconds: z.number().min(1).max(10), assetIds: z.array(z.uuid()), keyframePath: z.string().optional(), keyframeStatus: z.enum(["idle", "queued", "running", "completed", "failed"]), keyframeError: z.string().optional(), videoPath: z.string().optional(), videoStatus: z.enum(["idle", "queued", "running", "completed", "failed"]), videoError: z.string().optional(), updatedAt: z.number() });
export default mvRoute("put", { projectId: z.uuid(), shots: z.array(shot).max(500) }, async req => ({ project: await service.saveStoryboard(req.body.projectId, req.body.shots) }));
