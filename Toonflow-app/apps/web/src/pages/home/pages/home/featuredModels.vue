<template>
  <section class="featuredModelsSection" aria-labelledby="featuredModelsTitle">
    <div class="sectionHeader">
      <div>
        <h2 id="featuredModelsTitle">高端模型能力</h2>
        <p class="sectionSubtitle">覆盖旗舰文本、图像、视频与音频模型，按当前账号权限实时可用。</p>
      </div>
      <button class="moreButton" type="button" @click="emit('openImage')">开始生图<icon-chevron-right :size="16" aria-hidden="true" /></button>
    </div>

    <div class="featuredModelsGrid">
      <button
        v-for="item in displayModels"
        :key="item.id"
        type="button"
        class="featuredModelCard"
        @click="handleSelect(item)">
        <div class="cardTop">
          <span class="categoryBadge">{{ categoryLabels[item.category] }}</span>
          <icon-arrow-up-right class="arrowIcon" :size="16" aria-hidden="true" />
        </div>
        <strong class="modelTitle">{{ item.displayLabel }}</strong>
        <p class="modelDescription">{{ item.description }}</p>
        <div class="tagList">
          <span v-for="tag in item.capabilityTags" :key="tag" class="capabilityTag">{{ tag }}</span>
        </div>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, shallowRef } from "vue";
import { IconArrowUpRight, IconChevronRight } from "@tabler/icons-vue";
import {
  formatFlatNodeModels,
  getLanguageModelCapabilities,
  getMediaModelCapabilities,
  readNodeModels,
  subscribeNodeModels,
  type NodeMediaModel,
} from "@toonflow/nodes-scaffold/nodeAi";
import { modelChoices } from "@/stores/settings";
import { currentUser } from "@/stores/multiTenant";
import { useWorkspaceStore } from "@/stores/workspace";

type FeaturedModelItem = {
  id: string;
  key?: string;
  displayLabel: string;
  category: "image" | "video" | "language" | "audio";
  capabilityTags: string[];
  description: string;
  targetRoute: "/image" | "/canvas-creation";
};

const emit = defineEmits<{ openImage: []; openCanvas: [] }>();
const workspaceStore = useWorkspaceStore();
const mediaModels = shallowRef<NodeMediaModel[]>([]);

const categoryLabels: Record<FeaturedModelItem["category"], string> = {
  image: "图像",
  video: "视频",
  language: "文本与多模态",
  audio: "音频",
};

const capabilityText: Record<string, string> = {
  textToText: "对话与剧本",
  vision: "图像理解",
  tools: "Agent 协同",
  textToImage: "文生图",
  imageToImage: "参考图编辑",
  imageInpainting: "局部重绘",
  textToVideo: "文生视频",
  imageToVideo: "图生视频",
  firstLastFrameToVideo: "首尾帧生成",
  textToSpeech: "语音朗读",
  textToAudio: "音效生成",
};

const fallbackShowcase: FeaturedModelItem[] = [
  {
    id: "preset-image",
    displayLabel: "旗舰图像生成与编辑",
    category: "image",
    capabilityTags: ["文生图", "参考图编辑", "高画质"],
    description: "适合概念设定、人物立绘与参考图风格延展。",
    targetRoute: "/image",
  },
  {
    id: "preset-video",
    displayLabel: "多镜头视频生成",
    category: "video",
    capabilityTags: ["图生视频", "首尾帧生成", "运镜控制"],
    description: "将关键帧画面转化为连贯动态镜头，适配短片制作。",
    targetRoute: "/canvas-creation",
  },
  {
    id: "preset-language",
    displayLabel: "多模态导演编排",
    category: "language",
    capabilityTags: ["图像理解", "Agent 协同", "分镜脚本"],
    description: "理解画面参考并驱动画布节点协同完成创作流程。",
    targetRoute: "/canvas-creation",
  },
  {
    id: "preset-audio",
    displayLabel: "自然人声与旁白合成",
    category: "audio",
    capabilityTags: ["语音朗读", "多语种"],
    description: "为分镜成片快速生成自然清晰的配音与旁白。",
    targetRoute: "/canvas-creation",
  },
];

const displayModels = computed<FeaturedModelItem[]>(() => {
  const flatMedia = formatFlatNodeModels(mediaModels.value);
  const flatLanguage = formatFlatNodeModels(modelChoices.value);

  const imageItems: FeaturedModelItem[] = flatMedia
    .filter(item => item.type === "image")
    .slice(0, 2)
    .map(item => ({
      id: `media-${item.key}`,
      key: item.key,
      displayLabel: item.displayLabel,
      category: "image",
      capabilityTags: getMediaModelCapabilities(item).map(cap => capabilityText[cap] || cap).slice(0, 3),
      description: "支持快捷出图与参考图编辑，可一键进入图片创作。",
      targetRoute: "/image",
    }));

  const videoItems: FeaturedModelItem[] = flatMedia
    .filter(item => item.type === "video")
    .slice(0, 2)
    .map(item => ({
      id: `media-${item.key}`,
      key: item.key,
      displayLabel: item.displayLabel,
      category: "video",
      capabilityTags: getMediaModelCapabilities(item).map(cap => capabilityText[cap] || cap).slice(0, 3),
      description: "支持画布多节点图生视频与首尾帧连贯生成。",
      targetRoute: "/canvas-creation",
    }));

  const languageItems: FeaturedModelItem[] = flatLanguage
    .filter(item => {
      const caps = getLanguageModelCapabilities(item);
      return caps.includes("vision") || caps.includes("tools");
    })
    .slice(0, 2)
    .map(item => ({
      id: `lang-${item.key}`,
      key: item.key,
      displayLabel: item.displayLabel,
      category: "language",
      capabilityTags: getLanguageModelCapabilities(item).map(cap => capabilityText[cap] || cap).slice(0, 3),
      description: "支持剧本拆解、拉片图像理解与画布 Agent 协同。",
      targetRoute: "/canvas-creation",
    }));

  const combined = [...imageItems, ...videoItems, ...languageItems].slice(0, 6);
  return combined.length ? combined : fallbackShowcase;
});

function handleSelect(item: FeaturedModelItem) {
  if (item.targetRoute === "/image" && currentUser.value?.role !== "user") {
    if (item.key) workspaceStore.setPendingQuickCreation({ prompt: "", model: item.key });
    emit("openImage");
    return;
  }
  emit("openCanvas");
}

async function loadMediaModels() {
  try {
    mediaModels.value = await readNodeModels<NodeMediaModel>("media");
  } catch {
    // 首页展示区静默降级为代表能力预览
  }
}

onScopeDispose(subscribeNodeModels(type => {
  if (type === "media") void loadMediaModels();
}));

onMounted(() => {
  void loadMediaModels();
});
</script>

<style lang="scss" scoped>
.featuredModelsSection {
  margin-top: 56px;

  .sectionHeader {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 18px;

    h2 {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 600;
    }

    .sectionSubtitle {
      margin: 4px 0 0;
      color: var(--loomora-text-muted);
      font-size: 13px;
    }

    .moreButton {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 36px;
      padding: 6px 10px;
      border: 0;
      border-radius: var(--ui-radius);
      background: transparent;
      color: var(--loomora-text-muted);
      font: inherit;
      font-size: 13px;
      cursor: pointer;

      &:hover {
        background: var(--el-fill-color);
        color: var(--loomora-text);
      }
    }
  }

  .featuredModelsGrid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
    gap: 16px;

    .featuredModelCard {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
      padding: 18px;
      border: 1px solid var(--loomora-border);
      border-radius: 16px;
      background: var(--loomora-surface-raised);
      color: var(--loomora-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
      transition: border-color 0.2s, transform 0.2s;

      &:hover {
        border-color: var(--el-color-primary-light-5);
        transform: translateY(-2px);

        .arrowIcon { color: var(--el-color-primary); }
      }

      &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }

      .cardTop {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;

        .categoryBadge {
          padding: 3px 8px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--el-color-primary) 10%, var(--loomora-surface));
          color: var(--el-color-primary);
          font-size: 12px;
          font-weight: 500;
        }

        .arrowIcon {
          color: var(--loomora-text-muted);
          transition: color 0.2s;
        }
      }

      .modelTitle {
        font-size: 15px;
        font-weight: 600;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }

      .modelDescription {
        margin: 0;
        color: var(--loomora-text-muted);
        font-size: 13px;
        line-height: 1.55;
      }

      .tagList {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: auto;
        padding-top: 4px;

        .capabilityTag {
          padding: 2px 8px;
          border-radius: 6px;
          border: 1px solid var(--loomora-border);
          color: var(--el-text-color-secondary);
          font-size: 11px;
        }
      }
    }
  }
}
</style>
