import { createRouter, createWebHashHistory, type RouteLocationNormalized } from "vue-router";
import { useHelloStore } from "@/stores/hello";
import { useWorkspaceStore } from "@/stores/workspace";
import { currentUser, publicWeb } from "@/stores/multiTenant";
import { adminRoute } from "@/pages/multiTenant/router";

const legacySectionRoutes: Record<string, string> = {
  home: "/home",
  image: "/image",
  projects: "/canvas-creation",
  canvasCreation: "/canvas-creation",
  explore: "/explore",
  assets: "/assets",
  trumanMap: "/truman-map",
  mvCreation: "/mv",
  mvWorkflow: "/mv",
};

function resolveLegacySection(to: RouteLocationNormalized) {
  const section = typeof to.query.section === "string" ? to.query.section : to.hash.replace(/^#/, "");
  const mapped = section ? legacySectionRoutes[section] : undefined;
  if (mapped && mapped !== "/home") return { path: mapped, replace: true };
  return true;
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: "/",
      redirect: () => publicWeb.value ? "/home" : "/hello",
    },
    {
      path: "/hello",
      beforeEnter: async () => publicWeb.value || await useHelloStore().load() ? { path: "/home", replace: true } : true,
      component: () => import("@/pages/hello/index.vue"),
    },
    {
      path: "/",
      component: () => import("@/pages/home/index.vue"),
      children: [
        {
          path: "home",
          name: "home",
          beforeEnter: resolveLegacySection,
          component: () => import("@/pages/home/pages/home/index.vue"),
        },
        {
          path: "image",
          name: "imageCreation",
          beforeEnter: () => currentUser.value?.role === "user" ? { path: "/home", replace: true } : true,
          component: () => import("@/pages/home/pages/image/index.vue"),
        },
        {
          path: "canvas-creation",
          name: "canvasCreation",
          component: () => import("@/pages/home/pages/projects/index.vue"),
        },
        {
          path: "projects",
          redirect: "/canvas-creation",
        },
        {
          path: "explore",
          name: "explore",
          component: () => import("@/pages/home/pages/explore/index.vue"),
        },
        {
          path: "assets",
          name: "assets",
          beforeEnter: () => currentUser.value?.role === "user" ? { path: "/home", replace: true } : true,
          component: () => import("@/pages/home/pages/assets/index.vue"),
        },
        {
          path: "truman-map",
          name: "trumanMap",
          component: () => import("@/pages/home/pages/trumanMap/index.vue"),
        },
        { path: "mv", name: "mvCreation", component: () => import("@/pages/home/pages/mv/index.vue") },
        { path: "mv/:projectId", name: "mvWorkflow", component: () => import("@/pages/home/pages/mv/workflow.vue") },
      ],
    },
    {
      path: "/canvas",
      redirect: "/workspace",
    },
    {
      path: "/workspace",
      beforeEnter: () => publicWeb.value && !useWorkspaceStore().project ? { path: "/home", replace: true } : true,
      component: () => import("@/pages/workspace/index.vue"),
    },
    adminRoute,
  ],
});
export default router;
