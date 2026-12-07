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
export default mvRoute("put", {
  projectId: z.uuid(),
  script: z.string().max(100000).optional(),
  creativeDirection: creativeDirectionSchema.optional(),
  directorBible: directorBibleSchema.optional(),
}, async req => ({
  project: await service.saveScript(req.body.projectId, {
    script: req.body.script,
    creativeDirection: req.body.creativeDirection,
    directorBible: req.body.directorBible,
  }),
}));
