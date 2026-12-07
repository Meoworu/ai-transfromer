<template>
  <div class="homePanel">
    <section class="creationPanel" aria-label="创建项目">
      <div class="brand">
        <h1>把想法做成画面</h1>
        <p>写下一个想法，从图片直出或 MV 制作开始创作。</p>
      </div>
      <div class="promptArea">
        <el-card class="promptCard" :class="{ draggingAttachments }" shadow="never" @dragenter.capture="dragEnterAttachments" @dragover.capture="dragOverAttachments" @dragleave.capture="dragLeaveAttachments" @drop.capture="dropAttachments">
          <div v-if="draggingAttachments" class="attachmentDropOverlay" role="status" aria-live="polite">
            <icon-paperclip :size="20" aria-hidden="true" />
            <strong>松开添加附件</strong>
            <span>图片、视频、文档或代码文件</span>
          </div>
          <input ref="attachmentInput" type="file" :accept="attachmentAccept" multiple hidden :disabled="disabled" @change="selectAttachments" />
          <attachmentList v-if="promptAttachments.length" class="promptAttachments" :attachments="promptAttachments" removable restorable :disabled="disabled" @remove="promptAttachments.splice($event, 1)" @restore="restoreAttachment" />
          <el-input ref="promptInput" v-model="prompt" type="textarea" :autosize="{ minRows: 3, maxRows: 8 }" resize="none" :disabled="disabled" :placeholder="promptPlaceholder" aria-label="创作描述" @paste.capture="pasteAttachments" />
          <template #footer>
            <div class="composerFooter">
              <div class="composerTools">
                <el-segmented v-if="canUseImageCreation" v-model="quickMode" class="modeSwitch" :options="quickModeOptions" :disabled="disabled" aria-label="创作方式" />
                <el-button class="attachmentButton" text circle :icon="IconPaperclip" :disabled="disabled" aria-label="添加附件" title="添加附件" @click="attachmentInput?.click()" />
                <workspacePicker v-if="quickMode === 'canvas'" ref="promptWorkspacePicker" v-model="workspaceDirectory" :disabled="disabled" />
              </div>
              <div class="sendActions">
                <modelPopover v-if="quickMode === 'canvas'" v-model="selectedModel" class="modelSelect" :disabled="disabled" :requireVision="promptAttachments.some(item => item.mimeType.startsWith('image/'))" />
                <el-button
                  class="sendButton"
                  type="primary"
                  :circle="quickMode === 'image' || !!workspaceDirectory"
                  :icon="quickMode === 'canvas' && !workspaceDirectory ? IconFolder : IconArrowUp"
                  :loading="loading"
                  :disabled="disabled || (quickMode === 'image' && !prompt.trim() && !promptAttachments.length)"
                  :aria-label="quickMode === 'canvas' && !workspaceDirectory ? '选择工作目录' : '开始创作'"
                  @click="quickMode === 'image' ? submitQuickImage() : workspaceDirectory ? submit() : promptWorkspacePicker?.chooseDirectory()">
                  <template v-if="quickMode === 'canvas' && !workspaceDirectory" #default>选择工作目录</template>
                </el-button>
              </div>
            </div>
          </template>
        </el-card>
        <p v-if="quickMode === 'canvas' && !workspaceDirectory" class="workspaceHint" role="status">请先选择一个空文件夹作为工作目录，画布和素材会保存在这里。</p>
      </div>
    </section>

    <section class="capabilityEntrySection" aria-label="核心创作入口">
      <div class="capabilityGrid">
        <button v-if="canUseImageCreation" type="button" class="capabilityCard" @click="emit('showSection', 'imageCreation')">
          <icon-photo-ai :size="20" class="capabilityIcon" aria-hidden="true" />
          <strong>图片创作</strong>
          <span>无需建目录，直出图与参考图编辑</span>
        </button>
        <button type="button" class="capabilityCard" @click="emit('showSection', 'mvCreation')">
          <icon-movie :size="20" class="capabilityIcon" aria-hidden="true" />
          <strong>MV制作</strong>
          <span>歌词成片，资产与分镜一站式制作</span>
        </button>
        <button type="button" class="capabilityCard" @click="emit('showSection', 'canvasCreation')">
          <icon-layout-grid :size="20" class="capabilityIcon" aria-hidden="true" />
          <strong>画布创作</strong>
          <span>多节点串联，图生视频与 Agent 协同</span>
        </button>
        <button type="button" class="capabilityCard" @click="emit('showSection', 'trumanMap')">
          <icon-cube :size="20" class="capabilityIcon" aria-hidden="true" />
          <strong>白模预演</strong>
          <span>3D 场景搭景、镜头调度与分镜预览</span>
        </button>
      </div>
    </section>

    <featuredModels @openImage="emit('showSection', 'imageCreation')" @openCanvas="emit('showSection', 'canvasCreation')" />
  </div>
</template>

<script setup lang="ts">
import { locale, translate } from "@toonflow/i18n/vue";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { ElMessage, type InputInstance } from "element-plus";
import { getReadableFileMimeType, readableFileAccept } from "@toonflow/server/documentFormats";
import { IconArrowUp, IconCube, IconFolder, IconLayoutGrid, IconMovie, IconPaperclip, IconPhotoAi } from "@tabler/icons-vue";
import modelPopover from "@/components/modelPopover.vue";
import attachmentList from "@/components/agent/attachmentList.vue";
import { createPastedTextFile, readTextAttachment } from "@/components/agent/textAttachments";
import type { AgentAttachment } from "@/components/agent/types";
import { useWorkspaceStore } from "@/stores/workspace";
import { currentUser } from "@/stores/multiTenant";
import workspacePicker from "@/pages/home/workspacePicker.vue";
import featuredModels from "./featuredModels.vue";

const props = defineProps<{ disabled: boolean; loading: boolean }>();
const emit = defineEmits<{
  // 新建项目卡片不传请求，由外壳选择文件夹新建或打开。
  create: [request?: { directory: string; prompt: string; attachments: AgentAttachment[]; model: string }];
  showSection: [section: string];
}>();
const workspaceStore = useWorkspaceStore();
const promptWorkspacePicker = ref<InstanceType<typeof workspacePicker>>();
const workspaceDirectory = ref(workspaceStore.project?.directory ?? "");
const canUseImageCreation = computed(() => currentUser.value?.role !== "user");
const quickMode = ref<"image" | "canvas">(canUseImageCreation.value ? "image" : "canvas");
const quickModeOptions = [{ label: "快速生图", value: "image" }, { label: "新建画布", value: "canvas" }];
const selectedModel = ref("");
watch(canUseImageCreation, allowed => {
  if (!allowed && quickMode.value === "image") quickMode.value = "canvas";
});
const prompt = ref("");
const promptInput = ref<InputInstance>();
const promptAttachments = ref<AgentAttachment[]>([]);
const attachmentInput = ref<HTMLInputElement>();
const attachmentAccept = `image/*,video/*,${readableFileAccept}`;
const draggingAttachments = ref(false);
let attachmentDragDepth = 0;
const placeholderPhrases = [
  "描述你想创作的内容，让灵感从这里开始…",
  "把一个故事灵感，变成一段精彩的短片…",
  "为你的主角设计独特的外形和性格…",
  "创作一段雨夜街头的电影感镜头…",
  "把这段文字拆解成连贯的分镜画面…",
  "为一场奇幻冒险生成场景和角色…",
  "为你的画面配上一段合适的音乐…",
  "写一段温暖的旁白，讲述这个故事…",
  "设计一支富有想象力的产品宣传片…",
  "从一句话开始，搭建你的创作工作流…",
];
const promptPlaceholder = ref(translate(placeholderPhrases[0]!));

onMounted(() => {
  window.addEventListener("dragend", clearAttachmentDrag, true);
  window.addEventListener("drop", clearAttachmentDrag, true);
  window.addEventListener("blur", clearAttachmentDrag);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let phraseIndex = 0;
  watch([() => !!prompt.value, locale], ([hasInput], _previous, onCleanup) => {
    if (reduceMotion) {
      promptPlaceholder.value = translate(placeholderPhrases[0]!);
      return;
    }
    if (hasInput) return;
    const segmenter = new Intl.Segmenter(locale.value, { granularity: "grapheme" });
    const phrases = placeholderPhrases.map(phrase => [...segmenter.segment(translate(phrase))].map(part => part.segment));
    let characterCount = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    promptPlaceholder.value = "";

    function typePlaceholder() {
      const phrase = phrases[phraseIndex]!;
      characterCount += deleting ? -1 : 1;
      promptPlaceholder.value = phrase.slice(0, characterCount).join("");
      let delay = deleting ? 35 : 85;
      if (characterCount === phrase.length) {
        deleting = true;
        delay = 1800;
      } else if (characterCount === 0) {
        deleting = false;
        phraseIndex = (phraseIndex + 1) % placeholderPhrases.length;
        delay = 300;
      }
      timer = setTimeout(typePlaceholder, delay);
    }

    timer = setTimeout(typePlaceholder, 300);
    onCleanup(() => clearTimeout(timer));
  }, { immediate: true });
});

onUnmounted(() => {
  window.removeEventListener("dragend", clearAttachmentDrag, true);
  window.removeEventListener("drop", clearAttachmentDrag, true);
  window.removeEventListener("blur", clearAttachmentDrag);
});
watch(() => props.disabled, disabled => {
  if (disabled) clearAttachmentDrag();
}, { flush: "sync" });

function submit() {
  emit("create", { directory: workspaceDirectory.value, prompt: prompt.value, attachments: [...promptAttachments.value], model: selectedModel.value });
}

function submitQuickImage() {
  workspaceStore.setPendingQuickCreation({
    prompt: prompt.value.trim(),
    attachments: [...promptAttachments.value],
  });
  emit("showSection", "imageCreation");
}

function pasteAttachments(event: ClipboardEvent) {
  if (props.disabled) return;
  try {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.length) {
      const file = createPastedTextFile(event.clipboardData?.getData("text/plain") ?? "");
      if (file) files.push(file);
    }
    if (!files.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    addAttachments(files);
  } catch (error) {
    event.preventDefault();
    event.stopImmediatePropagation();
    ElMessage.error(error instanceof Error ? error.message : "添加附件失败，请重试");
  }
}

function selectAttachments(event: Event) {
  const input = event.target as HTMLInputElement;
  addAttachments(Array.from(input.files ?? []));
  input.value = "";
}

function clearAttachmentDrag() {
  attachmentDragDepth = 0;
  draggingAttachments.value = false;
}

function dragEnterAttachments(event: DragEvent) {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  event.stopPropagation();
  if (props.disabled) return clearAttachmentDrag();
  attachmentDragDepth++;
  draggingAttachments.value = true;
}

function dragOverAttachments(event: DragEvent) {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = props.disabled ? "none" : "copy";
  if (props.disabled) return clearAttachmentDrag();
  attachmentDragDepth = Math.max(1, attachmentDragDepth);
  draggingAttachments.value = true;
}

function dragLeaveAttachments(event: DragEvent) {
  if (!draggingAttachments.value) return;
  attachmentDragDepth = Math.max(0, attachmentDragDepth - 1);
  const target = event.currentTarget;
  if (!attachmentDragDepth || (target instanceof Node && event.relatedTarget instanceof Node && !target.contains(event.relatedTarget))) clearAttachmentDrag();
}

function dropAttachments(event: DragEvent) {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  event.stopPropagation();
  clearAttachmentDrag();
  addAttachments(Array.from(event.dataTransfer.files));
}

function addAttachments(files: File[]) {
  if (props.disabled) return;
  for (const file of files) {
    const readableMimeType = getReadableFileMimeType(file.name, file.type);
    const mimeType = readableMimeType ?? file.type.split(";")[0]!.trim().toLowerCase();
    if (!readableMimeType && !/^(image|video)\//.test(mimeType)) {
      ElMessage.warning("只支持图片、视频和受支持的文本或文档文件");
      continue;
    }
    if (!file.size || file.size > 100 * 1024 * 1024) {
      ElMessage.warning("附件不能为空且不能超过 100 MB");
      continue;
    }
    if (mimeType === "text/plain" && file.size > 400000) {
      ElMessage.warning("文本附件不能超过 400 KB（400000 字节），请缩减内容后重试。");
      continue;
    }
    if (promptAttachments.value.length >= 20) {
      ElMessage.warning("每条消息最多添加 20 个附件");
      break;
    }
    promptAttachments.value.push({ name: file.name, path: "", mimeType, file });
  }
}

async function restoreAttachment(index: number) {
  const attachment = promptAttachments.value[index];
  if (attachment?.mimeType !== "text/plain" || props.disabled) return;
  try {
    const text = await readTextAttachment(attachment);
    const currentIndex = promptAttachments.value.indexOf(attachment);
    if (currentIndex < 0 || props.disabled) return;
    prompt.value += `${prompt.value ? "\n" : ""}${text}`;
    promptAttachments.value.splice(currentIndex, 1);
    await nextTick();
    promptInput.value?.focus();
    promptInput.value?.textarea?.setSelectionRange(prompt.value.length, prompt.value.length);
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "取回文本失败，请重试");
  }
}
</script>

<style lang="scss" scoped>
.homePanel {
  max-width: 1120px;
  margin: clamp(40px, 7vh, 88px) auto 0;
  color: var(--loomora-text);

  .creationPanel {
    position: relative;
    max-width: 980px;
    margin: 0 auto clamp(62px, 9vh, 96px);

    .brand {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-bottom: 32px;

      .eyebrow {
        margin-bottom: 18px;
        color: var(--el-color-primary);
        font-size: 0.8125rem;
        font-weight: 600;
        letter-spacing: 0.06em;
      }

      h1 {
        margin: 0;
        font-family: var(--loomora-font-title);
        font-size: clamp(2.25rem, 4.2vw, 3.75rem);
        font-weight: 500;
        line-height: 1.16;
        letter-spacing: -0.035em;
      }

      p { margin: 15px 0 0; color: var(--loomora-text-muted); font-size: 1rem; line-height: 1.6; }
    }

    .promptArea {
      position: relative;

      .promptCard {
        position: relative;
        border-radius: 22px;
        border-color: var(--loomora-border);
        background: var(--loomora-surface-raised);
        box-shadow: 0 12px 40px rgb(64 45 30 / 7%), 0 1px 0 color-mix(in srgb, var(--loomora-text) 5%, transparent) inset;
        transition: border-color 0.2s, box-shadow 0.2s;

        &:focus-within, &.draggingAttachments {
          border-color: var(--el-color-primary-light-5);
          box-shadow: 0 12px 40px rgb(64 45 30 / 7%);
        }

        :deep(.el-card__body) {
          padding: 28px 32px 16px;
        }

        .attachmentDropOverlay {
          position: absolute;
          inset: 0;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          border-radius: inherit;
          background: var(--el-bg-color);
          color: var(--el-text-color-primary);
          pointer-events: none;

          > svg { color: var(--el-text-color-secondary); }
          strong { font-size: 14px; font-weight: 500; }
          span { color: var(--el-text-color-secondary); font-size: 12px; }
        }

        .promptAttachments {
          margin-bottom: 12px;
        }

        :deep(.el-textarea__inner) {
          padding: 4px 0;
          box-shadow: none;
          background: transparent;
          font-size: 1.0625rem;
          line-height: 1.9;
        }

        :deep(.el-card__footer) {
          padding: 12px 24px 20px;
          border-top: 0;
          background: transparent;
        }

        .composerFooter {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;

          .composerTools {
            display: flex;
            align-items: center;
            flex: 1 1 160px;
            min-width: 0;
            gap: 6px;

            .attachmentButton {
              flex-shrink: 0;
              width: 36px;
              height: 36px;
              margin: 0;
              background: var(--el-fill-color-light);
              color: var(--el-text-color-regular);

              &:hover:not(:disabled) {
                background: var(--el-color-primary-light-9);
                color: var(--el-color-primary);
              }
            }

            :deep(.workspaceButton) {
              max-width: calc(100% - 42px);
              height: 36px;
              margin: 0;
              padding: 0 10px;
              border-radius: calc(var(--ui-radius) * 2);
              color: var(--el-text-color-secondary);
            }
          }

          .sendActions {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            min-width: 0;
            max-width: 100%;
            margin-inline-start: auto;
            gap: 8px;

            .modelSelect {
              min-width: 0;
              max-width: 280px;
              font-family: var(--loomora-font-mono);

              :deep(.el-select__wrapper) {
                height: 36px;
                border-radius: calc(var(--ui-radius) * 2);
              }
            }

            .sendButton {
              flex-shrink: 0;
              height: 38px;
              margin: 0;
              border-radius: calc(var(--ui-radius) * 2);

              &.is-circle { width: 38px; border-radius: 50%; }
            }
          }

          @media (max-width: 560px) {
            .composerTools { flex-basis: 100%; }

            .sendActions {
              width: 100%;
              justify-content: space-between;

              .modelSelect { flex: 1; }
            }
          }
        }

        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      }

      .workspaceHint {
        margin: 12px 16px 0;
        color: var(--el-text-color-secondary);
        font-size: 12px;
        line-height: 1.7;
      }
    }
  }

  .capabilityEntrySection {
    margin-top: 28px;

    .capabilityGrid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
      gap: 14px;

      .capabilityCard {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
        min-height: 92px;
        padding: 16px 18px;
        border: 1px solid var(--loomora-border);
        border-radius: 16px;
        background: var(--loomora-surface-raised);
        color: var(--loomora-text);
        font: inherit;
        text-align: start;
        cursor: pointer;
        transition: border-color 0.2s, transform 0.2s;

        &:hover {
          border-color: color-mix(in srgb, var(--el-color-primary) 48%, var(--loomora-border));
          background: var(--loomora-surface-hover);
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgb(0 0 0 / 32%);
        }
        &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
        .capabilityIcon { color: var(--el-color-primary); }
        strong { font-size: 15px; font-weight: 600; }
        span { color: var(--loomora-text-muted); font-size: 12px; line-height: 1.5; }
      }
    }
  }

  @media (max-width: 640px) {
    margin-top: 40px;
    .creationPanel .brand { margin-bottom: 24px; }
    .creationPanel .promptArea .promptCard :deep(.el-card__body) { padding: 20px 20px 10px; }
  }
}
</style>
