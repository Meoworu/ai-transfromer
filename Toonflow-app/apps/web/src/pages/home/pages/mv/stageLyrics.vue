<template>
  <section class="stage">
    <header class="stageHeader">
      <h2>1. 原始歌词</h2>
      <p class="stageHint">粘贴或输入完整歌词；如有本地歌曲音频，可一并上传用于最终成片合轨。</p>
    </header>

    <el-input
      v-model="lyrics"
      class="lyricsInput"
      type="textarea"
      :rows="12"
      maxlength="20000"
      showWordLimit
      placeholder="输入或粘贴歌词（支持分段标记）" />

    <div class="audioBox">
      <div class="audioHeader">
        <div>
          <strong>背景歌曲音频（选填）</strong>
          <p>{{ project.audio ? `${project.audio.fileName}${project.audio.durationSeconds ? ` · ${project.audio.durationSeconds}s` : ""}` : "未上传音频，合成时将导出纯画面静音成片" }}</p>
        </div>
        <div class="audioActions">
          <input ref="audioInput" type="file" accept="audio/*" hidden :disabled="uploading" @change="upload" />
          <el-button :loading="uploading" @click="audioInput?.click()">
            {{ project.audio ? "替换音频" : "上传音频" }}
          </el-button>
          <el-button v-if="project.audio" type="danger" plain :loading="removingAudio" @click="removeAudio">移除</el-button>
        </div>
      </div>
      <audio v-if="project.audio" class="audioPlayer" controls :src="mvMedia(project.id, project.audio.relativePath)" />
    </div>

    <div class="footerActions">
      <el-button type="primary" :loading="saving" @click="save">保存歌词并下一步</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { mvDelete, mvMedia, mvPost, mvPut, type MvProject } from "@/lib/mvApi";

const props = defineProps<{ project: MvProject }>();
const emit = defineEmits<{ refresh: []; next: [] }>();
const lyrics = ref(props.project.lyrics);
const audioInput = ref<HTMLInputElement>();
const saving = ref(false);
const uploading = ref(false);
const removingAudio = ref(false);

watch(() => props.project.lyrics, value => { lyrics.value = value; });

async function save() {
  saving.value = true;
  try {
    await mvPut("saveLyrics", { projectId: props.project.id, lyrics: lyrics.value });
    emit("refresh");
    ElMessage.success("歌词已保存");
    emit("next");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    saving.value = false;
  }
}

async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  uploading.value = true;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await mvPost("uploadAudio", {
        projectId: props.project.id,
        fileName: file.name,
        mimeType: file.type || "audio/mpeg",
        dataBase64: String(reader.result).split(",")[1],
      });
      emit("refresh");
      ElMessage.success("音频已上传");
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : "上传失败");
    } finally {
      uploading.value = false;
    }
  };
  reader.onerror = () => {
    uploading.value = false;
    ElMessage.error("读取音频失败");
  };
  reader.readAsDataURL(file);
}

async function removeAudio() {
  removingAudio.value = true;
  try {
    await mvDelete(`removeAudio?projectId=${encodeURIComponent(props.project.id)}`);
    emit("refresh");
    ElMessage.success("音频已移除");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "移除失败");
  } finally {
    removingAudio.value = false;
  }
}
</script>

<style scoped lang="scss">
.stage {
  max-width: 880px;

  .stageHeader {
    margin-bottom: 14px;

    h2 { margin: 0; font-size: 18px; }
    .stageHint { margin: 4px 0 0; font-size: 13px; color: var(--loomora-text-muted); }
  }

  .lyricsInput {
    margin-bottom: 16px;
  }

  .audioBox {
    padding: 14px 16px;
    border: 1px solid var(--loomora-border);
    border-radius: 12px;
    background: var(--loomora-canvas);
    margin-bottom: 18px;

    .audioHeader {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;

      strong { font-size: 14px; }
      p { margin: 2px 0 0; font-size: 12px; color: var(--loomora-text-muted); font-variant-numeric: tabular-nums; }
    }

    .audioActions {
      display: flex;
      gap: 8px;
    }

    .audioPlayer {
      width: 100%;
      margin-top: 12px;
    }
  }

  .footerActions {
    display: flex;
    justify-content: flex-end;
  }
}
</style>
