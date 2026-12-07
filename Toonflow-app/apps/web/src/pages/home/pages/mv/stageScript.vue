<template>
  <section class="stage">
    <h2>2. AI改写</h2>
    <div class="directionPanel">
      <div class="directionRow">
        <div class="directionField">
          <label>情绪基调</label>
          <el-select v-model="direction.mood" filterable allowCreate defaultFirstOption placeholder="选择或输入情绪基调">
            <el-option v-for="item in moodPresets" :key="item" :label="item" :value="item" />
          </el-select>
        </div>
        <div class="directionField">
          <label>叙事模式</label>
          <el-select v-model="direction.narrativeMode" placeholder="选择叙事模式">
            <el-option v-for="item in narrativeModes" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
      </div>
      <div class="directionField">
        <label>导演构思 / 色调补充（选填）</label>
        <el-input v-model="direction.directorNotes" maxlength="1000" placeholder="例如：雨夜霓虹与老旧电车、冷青对比暖橙，围绕一只旧怀表展开回忆" />
      </div>
    </div>

    <div class="modelRow">
      <mvModelSelect v-model:providerId="providerId" v-model:modelId="modelId" :options="models.text" placeholder="选择文本模型" />
      <el-input v-model="instruction" placeholder="附加改写指令（可选）" />
      <el-button type="primary" :loading="rewriting" :disabled="!providerId || !modelId" @click="rewrite('all')">AI改写（圣经 + 剧本）</el-button>
      <el-button :loading="rewriting" :disabled="!providerId || !modelId || !hasBible" @click="rewrite('scriptOnly')">按当前圣经重写剧本</el-button>
    </div>

    <div class="bibleSection">
      <button class="bibleToggle" type="button" @click="bibleExpanded = !bibleExpanded">
        <span>导演视觉圣经（5 维视觉总纲）</span>
        <span>{{ bibleExpanded ? "收起" : "展开" }}</span>
      </button>
      <div v-show="bibleExpanded" class="bibleGrid">
        <div class="bibleItem wide">
          <label>1. 核心主题与情绪弧线（起承转合）</label>
          <el-input v-model="bible.themeAndArc" type="textarea" :rows="2" maxlength="2000" placeholder="前奏 → 主歌 → 副歌 → 尾声的情绪递进脉络" />
        </div>
        <div class="bibleItem">
          <label>2. 主色调与光影基调</label>
          <el-input v-model="bible.colorAndLighting" type="textarea" :rows="2" maxlength="1000" placeholder="全片统一色彩体系与光线氛围" />
        </div>
        <div class="bibleItem">
          <label>3. 时代背景与世界观设定</label>
          <el-input v-model="bible.worldSetting" type="textarea" :rows="2" maxlength="1000" placeholder="统一的环境语境与空间气质" />
        </div>
        <div class="bibleItem">
          <label>4. 贯穿全片的核心视觉隐喻 / 母题</label>
          <el-input v-model="bible.coreMetaphors" type="textarea" :rows="2" maxlength="1000" placeholder="1~2 个反复呼应的象征物或意象" />
        </div>
        <div class="bibleItem">
          <label>5. 镜头节奏与运镜策略</label>
          <el-input v-model="bible.cameraStrategy" type="textarea" :rows="2" maxlength="1000" placeholder="各段落景别、剪辑节奏与运镜偏好" />
        </div>
      </div>
    </div>

    <el-input v-model="script" class="scriptInput" type="textarea" :rows="14" placeholder="视觉剧本" />
    <div class="footerActions">
      <el-button type="primary" :loading="saving" @click="save">保存导演圣经与剧本</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { mvPost, mvPut, type MvCreativeDirection, type MvDirectorBible, type MvModelCatalog, type MvProject } from "@/lib/mvApi";
import mvModelSelect from "./mvModelSelect.vue";

const props = defineProps<{ project: MvProject; models: MvModelCatalog }>();
const emit = defineEmits<{ refresh: [] }>();

const moodPresets = ["治愈温暖", "孤独忧郁", "热血燃情", "怀旧伤感", "梦幻空灵", "暗黑悬疑"];
const narrativeModes = [
  { value: "storyline", label: "剧情故事线（起承转合）" },
  { value: "moodboard", label: "意识流意境（氛围隐喻）" },
  { value: "performanceMix", label: "舞台表演与剧情穿插" },
] as const;

const providerId = ref(props.project.models.textProviderId || "");
const modelId = ref(props.project.models.textModelId || "");
const instruction = ref("");
const rewriting = ref(false);
const saving = ref(false);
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
const bibleExpanded = ref(hasBible.value);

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
  bibleExpanded.value = hasBible.value;
}, { deep: true });

async function rewrite(mode: "all" | "scriptOnly") {
  rewriting.value = true;
  try {
    await mvPost("rewriteScript", {
      projectId: props.project.id,
      providerId: providerId.value,
      modelId: modelId.value,
      instruction: instruction.value,
      mode,
      creativeDirection: { ...direction },
      ...(mode === "scriptOnly" ? { directorBible: { ...bible } } : {}),
    });
    bibleExpanded.value = true;
    emit("refresh");
    ElMessage.success(mode === "all" ? "已生成导演视觉圣经与剧本" : "已按当前圣经重写剧本");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "改写失败");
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
    ElMessage.success("已保存导演视觉圣经与剧本");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "保存失败");
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped lang="scss">
.stage {
  max-width: 960px;

  .directionPanel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    margin-bottom: 14px;
    border: 1px solid var(--el-border-color);
    border-radius: 12px;
    background: var(--el-fill-color-lighter);
  }

  .directionRow {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .directionField {
    display: flex;
    flex-direction: column;
    gap: 6px;

    label {
      font-size: 13px;
      font-weight: 500;
      color: var(--el-text-color-regular);
    }
  }

  .modelRow {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 14px;
    align-items: center;

    .el-input {
      flex: 1;
      min-width: 180px;
    }
  }

  .bibleSection {
    margin-bottom: 14px;
    border: 1px solid var(--el-border-color);
    border-radius: 12px;
    overflow: hidden;
  }

  .bibleToggle {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-primary);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }

  .bibleGrid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    padding: 16px;
  }

  .bibleItem {
    display: flex;
    flex-direction: column;
    gap: 6px;

    &.wide {
      grid-column: 1 / -1;
    }

    label {
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }

  .scriptInput {
    margin-bottom: 12px;
  }

  .footerActions {
    display: flex;
    justify-content: flex-end;
  }
}
</style>
