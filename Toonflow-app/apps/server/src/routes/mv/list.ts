import { mvRoute } from "@/lib/mvRoute";
import * as store from "@/utils/mv/store";
export default mvRoute("get", {}, async () => ({ projects: await store.listProjects() }));
