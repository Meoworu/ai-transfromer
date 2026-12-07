import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as service from "@/utils/mv/service";
const creativeDirectionSchema = z.object({
  mood: z.string().trim().max(60),
  narrativeMode: z.enum(["storyline", "moodboard", "performanceMix"]),
  directorNotes: z.string().max(1000).optional(),
});
const directorBibleSchema = z.object({
  themeAndArc: z.string().max(2000),
  colorAndLighting: z.string().max(1000),
  worldSetting: z.string().max(1000),
  coreMetaphors: z.string().max(1000),
  cameraStrategy: z.string().max(1000),
});
export default mvRoute("post", {
  projectId: z.uuid(),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  instruction: z.string().max(5000).optional(),
  mode: z.enum(["all", "scriptOnly"]).optional(),
  creativeDirection: creativeDirectionSchema.optional(),
  directorBible: directorBibleSchema.optional(),
}, async req => ({
  project: await service.rewriteScript(req.body.projectId, req.body.providerId, req.body.modelId, {
    instruction: req.body.instruction,
    mode: req.body.mode,
    creativeDirection: req.body.creativeDirection,
    directorBible: req.body.directorBible,
  }),
}));
