import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
export default mvRoute("post", { projectId: z.uuid(), fileName: z.string().min(1).max(255), mimeType: z.string().startsWith("audio/"), dataBase64: z.string().min(1).max(70_000_000) }, async req => ({ project: await service.uploadAudio(req.body.projectId, req.body.fileName, req.body.mimeType, req.body.dataBase64) }));
