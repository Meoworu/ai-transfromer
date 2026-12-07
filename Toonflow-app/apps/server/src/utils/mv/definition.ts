import type { WorkflowDefinition } from "../workflow/types";
import type { MvStageId } from "./types";

export const mvWorkflow: WorkflowDefinition<MvStageId> = {
  type: "mv", version: 1,
  stages: [
    { id: "lyrics", label: "原始歌词", dependsOn: [] },
    { id: "script", label: "MV剧本生成", dependsOn: ["lyrics"] },
    { id: "assets", label: "资产提取生成", dependsOn: ["script"] },
    { id: "video", label: "视频制作", dependsOn: ["assets"] },
    { id: "assemble", label: "合成MV", dependsOn: ["video"] },
  ],
};
export const mvStyles = ["国漫2.5D", "CG3D", "日系二次元", "写实电影", "赛博朋克"];
export const mvMoodPresets = ["治愈温暖", "孤独忧郁", "热血燃情", "怀旧伤感", "梦幻空灵", "暗黑悬疑"];
export const mvNarrativeModes = [
  { id: "storyline", label: "剧情故事线", description: "围绕主角关系与起承转合推进完整叙事" },
  { id: "moodboard", label: "意识流意境", description: "以情绪氛围、色彩隐喻与意象蒙太奇为主" },
  { id: "performanceMix", label: "舞台表演与剧情穿插", description: "歌手表演张力与剧情片段交替呼应" },
] as const;
