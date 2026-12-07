<template>
  <el-dialog v-model="visible" title="新建 MV 项目" width="520px" @closed="reset">
    <el-form ref="formRef" :model="form" :rules="rules" labelPosition="top">
      <el-form-item label="歌曲名" prop="songName"><el-input v-model="form.songName" maxlength="100" /></el-form-item>
      <el-form-item label="风格"><el-select v-model="form.style"><el-option v-for="item in styles" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="画面比例"><el-select v-model="form.aspectRatio"><el-option v-for="item in ['16:9', '9:16', '1:1']" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="分辨率"><el-select v-model="form.resolution"><el-option v-for="item in ['720p', '1080p']" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="视频时长"><el-select v-model="form.durationSeconds"><el-option v-for="item in [30, 60, 90, 180]" :key="item" :label="`${item}s`" :value="item" /></el-select></el-form-item>
    </el-form>
    <template #footer><el-button @click="visible = false">取消</el-button><el-button type="primary" :loading="loading" @click="submit">创建</el-button></template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import { mvPost } from "@/lib/mvApi";
const emit = defineEmits<{ created: [id: string] }>();
const visible = ref(false); const loading = ref(false); const formRef = ref();
const styles = ["国漫2.5D", "CG3D", "日系二次元", "写实电影", "赛博朋克"];
const form = reactive({ songName: "", style: styles[0]!, aspectRatio: "16:9", resolution: "1080p", durationSeconds: 30 });
const rules = { songName: [{ required: true, message: "请输入歌曲名", trigger: "blur" }] };
function open() { visible.value = true; }
function reset() { form.songName = ""; }
async function submit() { if (!await formRef.value?.validate().catch(() => false)) return; loading.value = true; try { const result = await mvPost<{ project: { id: string } }>("create", form); visible.value = false; emit("created", result.project.id); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "创建失败"); } finally { loading.value = false; } }
defineExpose({ open });
</script>
