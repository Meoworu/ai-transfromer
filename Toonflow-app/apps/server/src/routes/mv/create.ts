import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as store from "@/utils/mv/store";
export default mvRoute("post", { songName: z.string().trim().min(1).max(100), style: z.string().trim().min(1), aspectRatio: z.enum(["16:9", "9:16", "1:1"]), resolution: z.enum(["720p", "1080p"]), durationSeconds: z.number().min(10).max(300) }, async req => ({
  project: await store.createProject({
    songName: String(req.body.songName).trim(),
    style: String(req.body.style).trim(),
    aspectRatio: req.body.aspectRatio,
    resolution: req.body.resolution,
    durationSeconds: Number(req.body.durationSeconds),
  }),
}));
