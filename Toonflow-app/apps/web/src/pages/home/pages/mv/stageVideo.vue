<template>
  <section class="stage">
    <header class="stageHeader">
      <div>
        <h2>4. 视频制作</h2>
        <p class="stageHint">先拆分镜（单镜默认最长 10s），再按「首帧图 → 图生视频」两步法生成各分镜视频片段。</p>
      </div>
      <el-button @click="addShot">新增分镜</el-button>
    </header>

    <div class="toolbarGrid">
      <div class="toolGroup">
        <span class="groupLabel">① 拆分镜</span>
        <mvModelSelect v-model:providerId="textProvider" v-model:modelId="textModel" :options="models.text" placeholder="文本模型" />
        <el-button :loading="splitting" :disabled="!textProvider || !textModel" @click="split">拆分镜</el-button>
      </div>
      <div class="toolGroup">
        <span class="groupLabel">② 首帧图</span>
        <mvModelSelect v-model:providerId="imageProvider" v-model:modelId="imageModel" :options="models.image" placeholder="图像模型" />
        <el-button type="primary" :loading="submittingAction === 'keyframe:pending' || hasRunningKeyframe" :disabled="!imageProvider || !imageModel" @click="generate('keyframe', 'pending')">批量生成首帧</el-button>
        <el-button v-if="hasFailedKeyframe" :loading="submittingAction === 'keyframe:failed'" :disabled="!imageProvider || !imageModel" @click="generate('keyframe', 'failed')">重试失败</el-button>
      </div>
      <div class="toolGroup">
        <span class="groupLabel">③ 分镜视频</span>
        <mvModelSelect v-model:providerId="videoProvider" v-model:modelId="videoModel" :options="models.video" placeholder="视频模型" />
        <el-button type="primary" :loading="submittingAction === 'video:pending' || hasRunningVideo" :disabled="!videoProvider || !videoModel" @click="generate('video', 'pending')">批量生成视频</el-button>
        <el-button v-if="hasFailedVideo" :loading="submittingAction === 'video:failed'" :disabled="!videoProvider || !videoModel" @click="generate('video', 'failed')">重试失败</el-button>
      </div>
    </div>

    <div v-if="!localShots.length" class="emptyState">
      <p>还没有分镜列表，点击「拆分镜」根据剧本自动拆分镜头，或手动新增分镜。</p>
      <div class="emptyActions">
        <el-button type="primary" :loading="splitting" :disabled="!textProvider || !textModel" @click="split">立即拆分镜</el-button>
        <el-button @click="addShot">手动新增</el-button>
      </div>
    </div>

    <div v-else class="shotList">
      <article v-for="shot in localShots" :key="shot.id" class="shotCard">
        <div class="shotMediaCol">
          <div class="mediaFrame">
            <video v-if="showVideoPreview(shot)" controls :src="mvMedia(project.id, shot.videoPath!)" />
            <img v-else-if="shot.keyframePath" :src="mvMedia(project.id, shot.keyframePath)" :alt="shot.title" />
            <div v-else class="mediaPlaceholder">
              <icon-movie :size="28" aria-hidden="true" />
              <span>等待生成首帧图</span>
            </div>
            <div v-if="shot.keyframePath && shot.videoPath" class="previewSwitch">
              <button type="button" :class="{ active: previewModes[shot.id] === 'keyframe' }" @click="previewModes[shot.id] = 'keyframe'">首帧</button>
              <button type="button" :class="{ active: previewModes[shot.id] !== 'keyframe' }" @click="previewModes[shot.id] = 'video'">视频</button>
            </div>
          </div>
          <div class="mediaActions">
            <el-button size="small" :loading="submittingAction === `keyframe:${shot.id}` || shot.keyframeStatus === 'running' || shot.keyframeStatus === 'queued'" :disabled="!imageProvider || !imageModel" @click="generate('keyframe', 'single', shot.id)">
              {{ shot.keyframePath ? "重绘首帧" : "生成首帧" }}
            </el-button>
            <el-button size="small" type="primary" :loading="submittingAction === `video:${shot.id}` || shot.videoStatus === 'running' || shot.videoStatus === 'queued'" :disabled="!videoProvider || !videoModel || !shot.keyframePath" @click="generate('video', 'single', shot.id)">
              {{ shot.videoPath ? "重做视频" : "生成视频" }}
            </el-button>
          </div>
        </div>

        <div class="shotFormCol">
          <div class="shotTopRow">
            <span class="shotOrder">#{{ String(shot.order).padStart(2, "0") }}</span>
            <el-input v-model="shot.title" class="shotTitle" placeholder="镜头标题" @input="dirty = true" />
            <label class="durationBox">
              <span>时长</span>
              <el-input v-model.number="shot.durationSeconds" type="number" min="1" max="10" @input="dirty = true" />
              <span>s</span>
            </label>
            <div class="orderButtons">
              <el-button size="small" :icon="IconArrowUp" title="上移" @click="moveShot(shot.id, -1)" />
              <el-button size="small" :icon="IconArrowDown" title="下移" @click="moveShot(shot.id, 1)" />
              <el-button size="small" type="danger" text :icon="IconTrash" title="删除" @click="removeShot(shot.id)" />
            </div>
          </div>

          <div class="promptGrid">
            <div class="promptField">
              <label>画面构图描述（首帧用）</label>
              <el-input v-model="shot.visualPrompt" type="textarea" :rows="2" placeholder="画面主体、景别、光影与构图" @input="dirty = true" />
            </div>
            <div class="promptField">
              <label>镜头运动描述（视频用）</label>
              <el-input v-model="shot.motionPrompt" type="textarea" :rows="2" placeholder="推拉摇移、主体动作与情绪节奏" @input="dirty = true" />
            </div>
          </div>

          <div class="shotBottomRow">
            <el-select v-model="shot.assetIds" multiple collapseTags collapseTagsTooltip placeholder="关联参考资产" class="assetSelect" @change="dirty = true">
              <el-option v-for="asset in project.assets" :key="asset.id" :label="asset.name" :value="asset.id" />
            </el-select>
            <div class="shotStatuses">
              <span class="statusPill" :class="`is-${shot.keyframeStatus}`">首帧：{{ statusLabel(shot.keyframeStatus) }}</span>
              <span class="statusPill" :class="`is-${shot.videoStatus}`">视频：{{ statusLabel(shot.videoStatus) }}</span>
            </div>
          </div>
          <p v-if="shot.keyframeError || shot.videoError" class="errorText">{{ shot.keyframeError || shot.videoError }}</p>
        </div>
      </article>
    </div>

    <div class="footerActions">
      <el-button type="primary" :loading="saving" @click="save(true)">保存分镜并下一步</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconArrowDown, IconArrowUp, IconMovie, IconTrash } from "@tabler/icons-vue";
import { mvMedia, mvPost, mvPut, type MvModelCatalog, type MvProject, type MvShot } from "@/lib/mvApi";
import mvModelSelect from "./mvModelSelect.vue";

const props = defineProps<{ project: MvProject; models: MvModelCatalog }>();
const emit = defineEmits<{ refresh: []; next: [] }>();
const textProvider = ref(props.project.models.textProviderId || "");
const textModel = ref(props.project.models.textModelId || "");
const imageProvider = ref(props.project.models.imageProviderId || "");
const imageModel = ref(props.project.models.imageModelId || "");
const videoProvider = ref(props.project.models.videoProviderId || "");
const videoModel = ref(props.project.models.videoModelId || "");
const localShots = ref<MvShot[]>(props.project.shots.map(item => ({ ...item, assetIds: [...item.assetIds] })));
const dirty = ref(false);
const splitting = ref(false);
const saving = ref(false);
const submittingAction = ref("");
const previewModes = reactive<Record<string, "keyframe" | "video">>({});

const statusText: Record<string, string> = { idle: "未开始", queued: "排队中", running: "生成中", completed: "已完成", failed: "失败" };
const statusLabel = (status: string) => statusText[status] || status;
const showVideoPreview = (shot: MvShot) => !!shot.videoPath && previewModes[shot.id] !== "keyframe";

const hasRunningKeyframe = computed(() => props.project.shots.some(item => item.keyframeStatus === "running" || item.keyframeStatus === "queued"));
const hasRunningVideo = computed(() => props.project.shots.some(item => item.videoStatus === "running" || item.videoStatus === "queued"));
const hasFailedKeyframe = computed(() => localShots.value.some(item => item.keyframeStatus === "failed"));
const hasFailedVideo = computed(() => localShots.value.some(item => item.videoStatus === "failed"));

watch(() => props.project.shots, next => {
  if (!dirty.value) { localShots.value = next.map(item => ({ ...item, assetIds: [...item.assetIds] })); return; }
  const remoteMap = new Map(next.map(item => [item.id, item]));
  localShots.value = localShots.value.map(item => {
    const remote = remoteMap.get(item.id);
    return remote ? { ...item, keyframeStatus: remote.keyframeStatus, keyframePath: remote.keyframePath, keyframeError: remote.keyframeError, videoStatus: remote.videoStatus, videoPath: remote.videoPath, videoError: remote.videoError } : item;
  });
}, { deep: true });

async function split() {
  splitting.value = true;
  try {
    await mvPost("splitStoryboard", { projectId: props.project.id, providerId: textProvider.value, modelId: textModel.value });
    dirty.value = false;
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "拆分失败");
  } finally {
    splitting.value = false;
  }
}

async function generate(kind: "keyframe" | "video", mode: string, shotId?: string) {
  submittingAction.value = `${kind}:${shotId || mode}`;
  try {
    if (dirty.value) await save(false);
    await mvPost(kind === "keyframe" ? "generateShotKeyframes" : "generateShotVideos", {
      projectId: props.project.id,
      providerId: kind === "keyframe" ? imageProvider.value : videoProvider.value,
      modelId: kind === "keyframe" ? imageModel.value : videoModel.value,
      mode,
      ...(shotId ? { shotIds: [shotId] } : {}),
    });
    emit("refresh");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "生成失败");
  } finally {
    submittingAction.value = "";
  }
}

async function save(advance = false) {
  saving.value = true;
  try {
    await mvPut("saveStoryboard", { projectId: props.project.id, shots: localShots.value });
    dirty.value = false;
    emit("refresh");
    ElMessage.success("分镜已保存");
    if (advance) emit("next");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    saving.value = false;
  }
}

function addShot() {
  dirty.value = true;
  localShots.value.push({ id: crypto.randomUUID(), order: localShots.value.length + 1, title: "新分镜", visualPrompt: "", motionPrompt: "", durationSeconds: 5, assetIds: [], keyframeStatus: "idle", videoStatus: "idle", updatedAt: Date.now() });
}

function removeShot(id: string) {
  const index = localShots.value.findIndex(item => item.id === id);
  if (index < 0) return;
  dirty.value = true;
  localShots.value.splice(index, 1);
  localShots.value.forEach((item, order) => { item.order = order + 1; });
}

function moveShot(id: string, offset: number) {
  const index = localShots.value.findIndex(item => item.id === id);
  const target = index + offset;
  if (target < 0 || target >= localShots.value.length) return;
  dirty.value = true;
  [localShots.value[index], localShots.value[target]] = [localShots.value[target]!, localShots.value[index]!];
  localShots.value.forEach((item, order) => { item.order = order + 1; });
}
</script>

<style scoped lang="scss">
.stage {
  .stageHeader {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;

    h2 { margin: 0; font-size: 18px; }
    .stageHint { margin: 4px 0 0; font-size: 13px; color: var(--loomora-text-muted); }
  }

  .toolbarGrid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
    gap: 10px;
    margin-bottom: 18px;

    .toolGroup {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      border: 1px solid var(--loomora-border);
      border-radius: 12px;
      background: var(--loomora-canvas);

      .groupLabel {
        font-size: 12px;
        font-weight: 600;
        color: var(--loomora-text-muted);
      }
    }
  }

  .emptyState {
    padding: 48px 20px;
    text-align: center;
    border: 1px dashed var(--loomora-border);
    border-radius: 14px;
    background: var(--loomora-canvas);
    color: var(--loomora-text-muted);

    .emptyActions {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin-top: 14px;
    }
  }

  .shotList {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 20px;
  }

  .shotCard {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    gap: 16px;
    padding: 14px;
    border: 1px solid var(--loomora-border);
    border-radius: 14px;
    background: var(--loomora-canvas);

    .shotMediaCol {
      display: flex;
      flex-direction: column;
      gap: 10px;

      .mediaFrame {
        position: relative;
        aspect-ratio: 16 / 9;
        border-radius: 10px;
        background: #08090b;
        overflow: hidden;

        img, video {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .mediaPlaceholder {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 100%;
          color: var(--loomora-text-subtle);
          font-size: 12px;
        }

        .previewSwitch {
          position: absolute;
          top: 8px;
          right: 8px;
          display: inline-flex;
          padding: 2px;
          border-radius: 8px;
          background: rgb(13 14 17 / 84%);

          button {
            border: 0;
            border-radius: 6px;
            padding: 3px 8px;
            background: transparent;
            color: #a1a7b3;
            font-size: 11px;
            cursor: pointer;

            &.active {
              background: var(--el-color-primary);
              color: #f2f3f5;
            }
          }
        }
      }

      .mediaActions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
    }

    .shotFormCol {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;

      .shotTopRow {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;

        .shotOrder {
          padding: 4px 8px;
          border-radius: 6px;
          background: var(--loomora-surface-raised);
          color: var(--el-color-primary);
          font-family: var(--loomora-font-mono);
          font-size: 12px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }

        .shotTitle {
          flex: 1;
          min-width: 140px;
        }

        .durationBox {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          color: var(--loomora-text-muted);

          .el-input {
            width: 70px;
            font-family: var(--loomora-font-mono);
          }
        }

        .orderButtons {
          display: inline-flex;
          gap: 4px;
        }
      }

      .promptGrid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;

        .promptField {
          display: flex;
          flex-direction: column;
          gap: 4px;

          label {
            font-size: 12px;
            color: var(--loomora-text-muted);
          }
        }
      }

      .shotBottomRow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;

        .assetSelect {
          flex: 1;
          min-width: 200px;
        }

        .shotStatuses {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;

          .statusPill {
            padding: 3px 8px;
            border-radius: 6px;
            background: var(--loomora-surface-raised);
            font-size: 12px;
            color: var(--loomora-text-muted);

            &.is-completed { color: var(--el-color-success); }
            &.is-running, &.is-queued { color: var(--el-color-primary); }
            &.is-failed { color: var(--el-color-danger); }
          }
        }
      }

      .errorText {
        margin: 0;
        font-size: 12px;
        color: var(--el-color-danger);
      }
    }
  }

  .footerActions {
    display: flex;
    justify-content: flex-end;
  }

  @media (max-width: 960px) {
    .shotCard {
      grid-template-columns: 1fr;

      .shotFormCol .promptGrid {
        grid-template-columns: 1fr;
      }
    }
  }
}
</style>
