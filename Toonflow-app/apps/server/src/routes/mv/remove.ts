import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as store from "@/utils/mv/store";
export default mvRoute("delete", { projectId: z.uuid() }, async req => { const projectId = req.query.projectId as string; await store.removeProject(projectId); return { projectId }; }, "query");
