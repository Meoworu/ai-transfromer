<template>
  <section class="stage">
    <header class="stageHeader">
      <h2>2. MV剧本生成</h2>
      <p class="stageHint">选好情绪和风格方向后直接点「AI 生成剧本」，色调、光影和镜头节奏会由 AI 自动生成。</p>
    </header>

    <div class="controlBar">
      <el-select v-model="direction.mood" class="compactSelect" filterable allowCreate defaultFirstOption placeholder="歌曲情绪">
        <el-option v-for="item in moodPresets" :key="item" :label="item" :value="item" />
      </el-select>
      <el-select v-model="direction.narrativeMode" class="compactSelect" placeholder="风格方向">
        <el-option v-for="item in narrativeModes" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <mvModelSelect v-model:providerId="providerId" v-model:modelId="modelId" :options="models.text" placeholder="选择文本模型" />
      <el-button type="primary" :loading="rewriting" :disabled="!providerId || !modelId" @click="rewrite('all')">
        {{ script ? "重新生成剧本" : "AI 生成剧本" }}
      </el-button>
    </div>

    <el-input
      v-model="direction.directorNotes"
      class="notesInput"
      maxlength="1000"
      clearable
      placeholder="补充想法（选填）：想加特定场景、色调或改写要求写这里，不填也可以直接生成" />

    <div class="bibleSection">
      <button class="bibleToggle" type="button" @click="bibleExpanded = !bibleExpanded">
        <span>
          画面风格设定
          <small class="bibleStatus">{{ hasBible ? "（AI 已自动生成，可展开微调）" : "（点击 AI 生成剧本后自动填充，无需手动填写）" }}</small>
        </span>
        <span class="toggleText">{{ bibleExpanded ? "收起" : "展开微调" }}</span>
      </button>
      <div v-show="bibleExpanded" class="bibleBody">
        <div class="bibleGrid">
          <div class="bibleItem wide">
            <label>主题与情绪起伏</label>
            <el-input v-model="bible.themeAndArc" type="textarea" :rows="2" maxlength="2000" placeholder="由 AI 自动生成：整首歌从开头到高潮的情绪变化" />
          </div>
          <div class="bibleItem">
            <label>主色调与光影</label>
            <el-input v-model="bible.colorAndLighting" type="textarea" :rows="2" maxlength="1000" placeholder="由 AI 自动生成：全片统一配色与光线氛围" />
          </div>
          <div class="bibleItem">
            <label>背景与世界观</label>
            <el-input v-model="bible.worldSetting" type="textarea" :rows="2" maxlength="1000" placeholder="由 AI 自动生成：故事发生的时代与环境" />
          </div>
          <div class="bibleItem">
            <label>核心意象 / 道具</label>
            <el-input v-model="bible.coreMetaphors" type="textarea" :rows="2" maxlength="1000" placeholder="由 AI 自动生成：贯穿全片的关键象征物" />
          </div>
          <div class="bibleItem">
            <label>镜头与运镜节奏</label>
            <el-input v-model="bible.cameraStrategy" type="textarea" :rows="2" maxlength="1000" placeholder="由 AI 自动生成：主歌与副歌的运镜节奏" />
          </div>
        </div>
        <div v-if="hasBible" class="bibleFooter">
          <el-button size="small" :loading="rewriting" :disabled="!providerId || !modelId" @click="rewrite('scriptOnly')">按微调后的设定重写剧本</el-button>
        </div>
      </div>
    </div>

    <el-input v-model="script" class="scriptInput" type="textarea" :rows="14" placeholder="点击上方「AI 生成剧本」后，这里会展示生成的 MV 视觉剧本，你也可以直接修改" />
    <div class="footerActions">
      <el-button type="primary" :loading="saving" @click="save">保存剧本并下一步</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { mvPost, mvPut, type MvCreativeDirection, type MvDirectorBible, type MvModelCatalog, type MvProject } from "@/lib/mvApi";
import mvModelSelect from "./mvModelSelect.vue";

const props = defineProps<{ project: MvProject; models: MvModelCatalog }>();
const emit = defineEmits<{ refresh: []; next: [] }>();

const moodPresets = ["治愈温暖", "孤独忧郁", "热血燃情", "怀旧伤感", "梦幻空灵", "暗黑悬疑"];
const narrativeModes = [
  { value: "storyline", label: "剧情故事" },
  { value: "moodboard", label: "意境氛围" },
  { value: "performanceMix", label: "舞台与剧情穿插" },
] as const;

const providerId = ref(props.project.models.textProviderId || "");
const modelId = ref(props.project.models.textModelId || "");
const rewriting = ref(false);
const saving = ref(false);
const bibleExpanded = ref(false);
const script = ref(props.project.script);

const direction = reactive<MvCreativeDirection>({
  mood: props.project.creativeDirection?.mood || moodPresets[0]!,
  narrativeMode: props.project.creativeDirection?.narrativeMode || "storyline",
  directorNotes: props.project.creativeDirection?.directorNotes || "",
});

const bible = reactive<MvDirectorBible>({
  themeAndArc: props.project.directorBible?.themeAndArc || "",
  colorAndLighting: props.project.directorBible?.colorAndLighting || "",
  worldSetting: props.project.directorBible?.worldSetting || "",
  coreMetaphors: props.project.directorBible?.coreMetaphors || "",
  cameraStrategy: props.project.directorBible?.cameraStrategy || "",
});

const hasBible = computed(() =>
  [bible.themeAndArc, bible.colorAndLighting, bible.worldSetting, bible.coreMetaphors, bible.cameraStrategy]
    .some(value => value.trim().length > 0),
);

watch(() => props.project.script, value => { script.value = value; });
watch(() => props.project.creativeDirection, value => {
  direction.mood = value?.mood || moodPresets[0]!;
  direction.narrativeMode = value?.narrativeMode || "storyline";
  direction.directorNotes = value?.directorNotes || "";
}, { deep: true });
watch(() => props.project.directorBible, value => {
  bible.themeAndArc = value?.themeAndArc || "";
  bible.colorAndLighting = value?.colorAndLighting || "";
  bible.worldSetting = value?.worldSetting || "";
  bible.coreMetaphors = value?.coreMetaphors || "";
  bible.cameraStrategy = value?.cameraStrategy || "";
  if (!hasBible.value) bibleExpanded.value = false;
}, { deep: true });

async function rewrite(mode: "all" | "scriptOnly") {
  rewriting.value = true;
  try {
    await mvPost("rewriteScript", {
      projectId: props.project.id,
      providerId: providerId.value,
      modelId: modelId.value,
      mode,
      creativeDirection: { ...direction },
      ...(mode === "scriptOnly" ? { directorBible: { ...bible } } : {}),
    });
    emit("refresh");
    ElMessage.success(mode === "all" ? "剧本与画面风格设定已生成" : "已按微调后的设定重写剧本");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "生成失败");
  } finally {
    rewriting.value = false;
  }
}

async function save() {
  saving.value = true;
  try {
    await mvPut("saveScript", {
      projectId: props.project.id,
      script: script.value,
      creativeDirection: { ...direction },
      directorBible: { ...bible },
    });
    emit("refresh");
    ElMessage.success("已保存");
    emit("next");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.stage {
  max-width: 920px;

  .stageHeader {
    margin-bottom: 14px;

    h2 {
      margin: 0;
      font-size: 18px;
    }

    .stageHint {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--loomora-text-muted);
    }
  }

  .controlBar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: 10px;

    .compactSelect {
      width: 150px;
    }
  }

  .notesInput {
    margin-bottom: 12px;
  }

  .bibleSection {
    margin-bottom: 12px;
    border: 1px solid var(--loomora-border);
    border-radius: 12px;
    background: var(--loomora-canvas);
    overflow: hidden;
  }

  .bibleToggle {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    padding: 10px 14px;
    border: 0;
    background: transparent;
    color: var(--loomora-text);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;

    .bibleStatus {
      font-weight: 400;
      color: var(--loomora-text-muted);
    }

    .toggleText {
      color: var(--el-color-primary);
      font-size: 12px;
    }
  }

  .bibleBody {
    padding: 14px;
    border-top: 1px solid var(--loomora-border);
  }

  .bibleGrid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .bibleItem {
    display: flex;
    flex-direction: column;
    gap: 4px;

    &.wide {
      grid-column: 1 / -1;
    }

    label {
      font-size: 12px;
      color: var(--loomora-text-muted);
    }
  }

  .bibleFooter {
    display: flex;
    justify-content: flex-end;
    margin-top: 10px;
  }

  .scriptInput {
    margin-bottom: 14px;
  }

  .footerActions {
    display: flex;
    justify-content: flex-end;
  }

  @media (max-width: 768px) {
    .bibleGrid {
      grid-template-columns: 1fr;
    }
  }
}
</style>
