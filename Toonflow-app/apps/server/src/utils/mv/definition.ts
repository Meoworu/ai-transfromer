import type { WorkflowDefinition } from "../workflow/types";
import type { MvStageId } from "./types";

export const mvWorkflow: WorkflowDefinition<MvStageId> = {
  type: "mv", version: 1,
  stages: [
    { id: "lyrics", label: "原始歌词", dependsOn: [] },
    { id: "script", label: "AI改写", dependsOn: ["lyrics"] },
    { id: "assets", label: "资产提取生成", dependsOn: ["script"] },
    { id: "video", label: "视频制作", dependsOn: ["assets"] },
    { id: "assemble", label: "合成MV", dependsOn: ["video"] },
  ],
};
export const mvStyles = ["国漫2.5D", "CG3D", "日系二次元", "写实电影", "赛博朋克"];
