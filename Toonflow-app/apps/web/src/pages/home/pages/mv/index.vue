<template>
  <section class="mvList" aria-labelledby="mvListTitle">
    <header class="mvListHeader">
      <h2 id="mvListTitle" class="mvListTitle">MV制作</h2>
      <p class="mvListSubtitle">从原始歌词、AI剧本、视觉资产到分镜视频与成片合成的一站式工作流。</p>
    </header>
    <div class="mvItems">
      <el-card class="mvLaunchCard" shadow="never" :bodyStyle="{ padding: '0', height: '100%' }">
        <button class="mvLaunch" type="button" :disabled="loading" :aria-busy="loading" title="配置歌曲与规格，新建 MV 创作项目" @click="dialogRef?.open()">
          <span class="launchIcon">
            <icon-plus :size="24" aria-hidden="true" />
          </span>
          <span class="launchText">
            <span class="launchTitle">新建 MV</span>
            <span class="launchDescription">或打开已有 MV 项目继续制作</span>
          </span>
        </button>
      </el-card>
      <el-card v-for="project in projects" :key="project.id" class="mvCard" shadow="never" :bodyStyle="{ padding: '0', height: '100%' }">
        <button class="mvEntry" type="button" :title="project.songName" :aria-label="`打开项目 ${project.songName}`" @click="router.push(`/mv/${project.id}`)">
          <span class="mvCover">
            <img v-if="project.coverPath" class="mvCoverImage" :src="mvMedia(project.id, project.coverPath)" :alt="project.songName" />
            <span v-else class="mvCoverPlaceholder">
              <icon-movie :size="36" aria-hidden="true" />
            </span>
          </span>
          <span class="mvInfo">
            <span class="mvName" :title="project.songName">{{ project.songName }}</span>
            <span class="mvMeta">{{ project.style }} · {{ project.aspectRatio }} · {{ project.resolution }} · {{ project.durationSeconds }}s</span>
            <span class="mvTime">{{ stageLabels[project.currentStage] || project.currentStage }} · {{ formatTime(project.updatedAt) }}</span>
          </span>
        </button>
        <el-dropdown class="mvActions" :class="{ actionsVisible: activeMenuId === project.id }" trigger="click" placement="bottom-end" :showArrow="false" @visibleChange="activeMenuId = $event ? project.id : ''">
          <el-button class="mvMenuButton" text :icon="IconDotsVertical" aria-label="更多操作" title="更多操作" />
          <template #dropdown>
            <el-dropdown-menu class="mvActionMenu" :aria-label="project.songName">
              <el-dropdown-item :icon="IconFolderOpen" @click="router.push(`/mv/${project.id}`)">打开</el-dropdown-item>
              <el-dropdown-item class="removeAction" :icon="IconTrash" divided @click="remove(project.id)">删除项目</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-card>
    </div>
    <createProjectDialog ref="dialogRef" @created="router.push(`/mv/${$event}`)" />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconDotsVertical, IconFolderOpen, IconMovie, IconPlus, IconTrash } from "@tabler/icons-vue";
import { locale } from "@toonflow/i18n/vue";
import { mvDelete, mvGet, mvMedia } from "@/lib/mvApi";
import createProjectDialog from "./createProjectDialog.vue";

type MvSummary = {
  id: string;
  songName: string;
  style: string;
  aspectRatio: string;
  resolution: string;
  durationSeconds: number;
  currentStage: string;
  coverPath?: string;
  updatedAt: number;
};

const router = useRouter();
const projects = ref<MvSummary[]>([]);
const loading = ref(false);
const activeMenuId = ref("");
const dialogRef = ref<InstanceType<typeof createProjectDialog>>();
const stageLabels: Record<string, string> = {
  lyrics: "原始歌词",
  script: "MV剧本生成",
  assets: "资产提取生成",
  video: "视频制作",
  assemble: "合成MV",
};

function formatTime(value: number) {
  return new Date(value).toLocaleString(locale.value, { hour12: false });
}

async function load() {
  loading.value = true;
  try {
    projects.value = (await mvGet<{ projects: MvSummary[] }>("list")).projects;
  } finally {
    loading.value = false;
  }
}

async function remove(id: string) {
  try {
    await ElMessageBox.confirm("删除此 MV 项目？项目文件也会一并删除。", "确认删除", { type: "warning" });
    await mvDelete(`remove?projectId=${encodeURIComponent(id)}`);
    await load();
  } catch (error) {
    if (error !== "cancel" && error !== "close") {
      ElMessage.error(error instanceof Error ? error.message : "删除失败");
    }
  }
}

onMounted(() => void load().catch(error => ElMessage.error(error instanceof Error ? error.message : "加载项目失败")));
</script>

<style lang="scss" scoped>
.mvList {
  max-width: 1280px;
  margin: 0 auto;

  .mvListHeader {
    margin: 0 0 20px;

    .mvListTitle {
      margin: 0;
      font-size: 22px;
      font-weight: 600;
      line-height: 1.5;
    }

    .mvListSubtitle {
      margin: 4px 0 0;
      color: var(--el-text-color-secondary);
      font-size: 13px;
    }
  }

  .mvItems {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
    grid-auto-rows: 1fr;
    gap: 20px;
  }
}

.mvLaunchCard {
  position: relative;
  border-radius: 18px;
  border: 1px dashed color-mix(in srgb, var(--el-color-primary) 40%, var(--loomora-border));
  background: color-mix(in srgb, var(--el-color-primary) 5%, var(--loomora-surface-raised));
  box-shadow: none;
  transition: border-color 0.2s, background-color 0.2s;

  &:hover {
    border-color: var(--el-color-primary);
    background: color-mix(in srgb, var(--el-color-primary) 9%, var(--loomora-surface-raised));
  }

  .mvLaunch {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 12px;
    width: 100%;
    height: 100%;
    min-height: 230px;
    padding: 24px;
    border: 0;
    border-radius: 18px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;

    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: -2px; }
    &:disabled { cursor: wait; opacity: 0.6; }

    .launchIcon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: var(--el-color-primary);
      color: var(--el-color-white);
    }

    .launchText {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: auto;

      .launchTitle { font-size: 1.125rem; font-weight: 600; line-height: 1.5; }
      .launchDescription { color: var(--el-text-color-regular); font-size: 13px; line-height: 1.6; }
    }
  }
}

.mvCard {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  border-color: var(--loomora-border);
  background: var(--loomora-surface-raised);
  box-shadow: 0 8px 26px rgb(64 45 30 / 6%);
  transition: border-color 0.2s, transform 0.2s, box-shadow 0.2s;

  &:hover {
    transform: translateY(-2px);
    border-color: color-mix(in srgb, var(--el-color-primary) 45%, var(--loomora-border));
    box-shadow: 0 12px 28px rgb(0 0 0 / 38%);
  }

  .mvEntry {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 230px;
    padding: 0;
    border: 0;
    border-radius: 18px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;

    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: -2px; }

    .mvCover {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 138px;
      overflow: hidden;
      background: var(--loomora-canvas);

      .mvCoverImage {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .mvCoverPlaceholder {
        color: var(--el-color-primary);
        opacity: 0.72;
      }
    }

    .mvInfo {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
      min-width: 0;
      margin-top: auto;
      padding: 14px 18px 16px;
      border-top: 1px solid var(--loomora-border);
      background: transparent;

      .mvName {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 1rem;
        font-weight: 600;
        line-height: 1.5;
      }

      .mvMeta {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: var(--loomora-font-mono);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        line-height: 1.5;
        color: var(--el-text-color-regular);
      }

      .mvTime {
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        line-height: 1.5;
        color: var(--el-text-color-secondary);
      }
    }
  }

  .mvActions {
    position: absolute;
    top: 12px;
    right: 12px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s;

    .mvMenuButton {
      width: 32px;
      height: 32px;
      margin: 0;
      padding: 0;
      border-radius: var(--ui-radius);
      background: var(--el-bg-color-overlay);
      color: var(--el-text-color-regular);

      &:hover, &[aria-expanded="true"] {
        background: var(--el-fill-color);
        color: var(--el-text-color-primary);
      }
    }
  }

  &:hover .mvActions, &:focus-within .mvActions, .mvActions.actionsVisible {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none), (any-pointer: coarse) {
    .mvActions { opacity: 1; pointer-events: auto; }
  }
}

.mvActionMenu {
  min-width: 150px;

  :deep(.removeAction:not(.is-disabled)) {
    color: var(--el-color-danger);
  }
}
</style>
