import { z } from "zod";
import { mvRoute } from "@/lib/mvRoute";
import * as store from "@/utils/mv/store";
export default mvRoute("get", { projectId: z.uuid() }, async req => ({ project: await store.getProject(req.query.projectId as string) }), "query");
