<template>
  <div class="accountPanel">
    <el-alert v-if="isRemoteConnection" title="远程连接暂不支持账号登录，请切回本机登录" type="info" :closable="false" />
    <el-alert v-else-if="!accountTransportSupported && !account" title="账号登录需要 HTTPS 或本机连接，请通过 Loomora Studio 本机地址访问" type="warning" :closable="false" />
    <section v-else-if="account" class="signedIn">
      <img :src="logoUrl" alt="Loomora" />
      <div>
        <strong>{{ account.name }}</strong>
        <p>{{ account.email }}</p>
        <p>剩余积分 {{ newApiQuotaText }}</p>
        <el-tag size="small" :type="account.toonflowKeyStatus === 'active' ? 'success' : account.toonflowKeyStatus === 'disabled' ? 'danger' : account.toonflowKeyStatus === 'missing' ? 'info' : 'warning'">
          Loomora 专属 API Key：{{ account.toonflowKeyStatus === 'active' ? '已就绪' : account.toonflowKeyStatus === 'disabled' ? '已停用' : account.toonflowKeyStatus === 'missing' ? '未开通或已删除' : '开通中' }}
        </el-tag>
        <el-button v-if="account.toonflowKeyStatus === 'pending' || account.toonflowKeyStatus === 'missing'" text :loading="submitting" @click="retryKey">{{ account.toonflowKeyStatus === 'missing' ? '创建专属 Key' : '重试开通' }}</el-button>
      </div>
      <el-button text type="danger" :loading="submitting" @click="logout">退出登录</el-button>
    </section>
    <section v-else class="authSection" aria-label="Loomora 登录与注册">
      <div class="authContent">
        <header class="authHeader">
          <div class="authLogo"><img :src="logoUrl" alt="Loomora" /></div>
          <div class="authInfo"><h3>登录 Loomora</h3><p>使用邮箱账号继续创作</p></div>
          <el-segmented v-model="authTab" class="authTabs" :options="authOptions" :disabled="submitting" block aria-label="登录或注册" />
        </header>
        <el-alert v-if="config && !config.registrationEnabled && authTab === 'register'" title="Loomora 暂未开放注册" type="info" :closable="false" showIcon />
        <el-alert v-if="config && !config.emailVerificationEnabled && authTab === 'register'" title="当前无需邮箱验证，注册后可直接使用邮箱登录" type="info" :closable="false" showIcon />
        <el-alert v-if="config?.turnstileEnabled" title="当前登录服务需要安全验证，请联系 Loomora 管理员" type="warning" :closable="false" />
        <el-form v-if="authTab === 'login' && !verificationRequired" class="authForm" labelPosition="top" :disabled="submitting" @submit.prevent="submitLogin">
          <p class="verificationHint">请使用 Loomora 账号邮箱和密码登录</p>
          <el-form-item label="邮箱"><el-input v-model="loginForm.email" type="email" autocomplete="email" placeholder="请输入邮箱" /></el-form-item>
          <el-form-item label="密码"><el-input v-model="loginForm.password" type="password" autocomplete="current-password" showPassword placeholder="请输入密码" /></el-form-item>
          <el-button class="submitButton" type="primary" nativeType="submit" :loading="submitting" :disabled="!loginReady">登录</el-button>
        </el-form>
        <el-form v-else-if="authTab === 'login'" class="authForm" labelPosition="top" :disabled="submitting" @submit.prevent="submitVerification">
          <p class="verificationHint">请输入验证器中的动态验证码</p>
          <el-form-item label="验证码"><el-input v-model="verificationCode" inputmode="numeric" autocomplete="one-time-code" /></el-form-item>
          <div class="authActions">
            <el-button class="backLink" link @click="verificationRequired = false">返回登录</el-button>
            <el-button class="submitButton" type="primary" nativeType="submit" :loading="submitting" :disabled="!verificationCode.trim()">验证并登录</el-button>
          </div>
        </el-form>
        <el-form v-else class="authForm" labelPosition="top" :disabled="submitting" @submit.prevent="submitRegister">
          <el-form-item label="邮箱"><el-input v-model="registerForm.email" type="email" autocomplete="email" placeholder="请输入邮箱" /></el-form-item>
          <el-form-item label="密码"><el-input v-model="registerForm.password" type="password" autocomplete="new-password" showPassword placeholder="至少 8 位" /></el-form-item>
          <el-form-item label="确认密码" :error="registerForm.confirmPassword && registerForm.confirmPassword !== registerForm.password ? '两次输入的密码不一致' : ''">
            <el-input v-model="registerForm.confirmPassword" type="password" autocomplete="new-password" showPassword placeholder="请再次输入密码" />
          </el-form-item>
          <el-form-item v-if="config?.emailVerificationEnabled" label="邮箱验证码">
            <div class="verificationRow">
              <el-input v-model="registerForm.code" autocomplete="one-time-code" placeholder="请输入邮箱验证码" />
              <el-button :disabled="!validEmail(registerForm.email) || codeCooldown > 0 || submitting" @click="sendCode">{{ codeCooldown ? `${codeCooldown} 秒后重试` : "发送验证码" }}</el-button>
            </div>
          </el-form-item>
          <el-button class="submitButton" type="primary" nativeType="submit" :loading="submitting" :disabled="!registerReady || !config?.registrationEnabled">创建 Loomora 账号</el-button>
        </el-form>
        <el-alert v-if="configError" :title="configError" type="error" :closable="false" showIcon />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import logoUrl from "@toonflow/assets/loomora.svg";
import http from "@/lib/http";
import { formatAccountError, getNewApiAuthVersion, newApiQuotaText, refreshNewApiSession, newApiAccountUser, nextNewApiAccountRequestGeneration } from "@/stores/settings";
import type { NewApiAccountConfig, NewApiLoginResult, NewApiUser } from "@toonflow/server/channel";
import { isRemoteConnection } from "@/lib/platform";

const props = withDefaults(defineProps<{ visible?: boolean }>(), { visible: true });
const emit = defineEmits<{ loggedIn: [] }>();
const account = newApiAccountUser;
const accountTransportSupported = window.isSecureContext
  && (window.location.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));
const config = ref<NewApiAccountConfig>();
const configError = ref("");
const authTab = ref("login");
const authOptions = [{ label: "登录", value: "login" }, { label: "注册", value: "register" }];
const loginForm = reactive({ email: "", password: "" });
const registerForm = reactive({ email: "", password: "", confirmPassword: "", code: "" });
const verificationCode = ref("");
const verificationRequired = ref(false);
const submitting = ref(false);
const codeCooldown = ref(0);
let cooldownTimer: ReturnType<typeof setInterval> | undefined;
const loginReady = computed(() => validEmail(loginForm.email) && !!loginForm.password && !submitting.value);
const registerReady = computed(() => validEmail(registerForm.email) && registerForm.password.length >= 8
  && registerForm.password.length <= 128 && registerForm.password === registerForm.confirmPassword
  && (!config.value?.emailVerificationEnabled || registerForm.code.trim().length === 6)
  && !submitting.value);

function validEmail(email: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()); }

async function refreshAccount() {
  try {
    await refreshNewApiSession();
    if (account.value) emit("loggedIn");
  }
  catch (error) { configError.value = formatAccountError(error, "读取 Loomora 账号失败"); }
}
async function loadConfig() {
  try { config.value = await http<NewApiAccountConfig>({ method: "GET", url: "/api/account/config" }); }
  catch (error) { configError.value = formatAccountError(error, "连接 Loomora 账号服务失败"); }
}
async function submitLogin() {
  if (!loginReady.value || props.visible === false) return;
  nextNewApiAccountRequestGeneration();
  submitting.value = true;
  try {
    const result = await http<NewApiLoginResult>({ method: "POST", url: "/api/account/login", data: { email: loginForm.email, password: loginForm.password } });
    verificationRequired.value = result.verificationRequired;
    if (result.verificationRequired) return;
    nextNewApiAccountRequestGeneration();
    account.value = result.user;
    ElMessage.success("登录成功");
    emit("loggedIn");
  } catch (error) { ElMessage.error(formatAccountError(error, "登录失败")); }
  finally { submitting.value = false; }
}
async function submitVerification() {
  if (!verificationCode.value.trim() || submitting.value) return;
  nextNewApiAccountRequestGeneration();
  submitting.value = true;
  try {
    const result = await http<NewApiLoginResult>({ method: "POST", url: "/api/account/verify", data: { code: verificationCode.value.trim() } });
    if (result.verificationRequired) throw new Error("动态验证未完成");
    nextNewApiAccountRequestGeneration();
    account.value = result.user;
    verificationRequired.value = false;
    verificationCode.value = "";
    ElMessage.success("登录成功");
    emit("loggedIn");
  } catch (error) { ElMessage.error(formatAccountError(error, "验证失败")); }
  finally { submitting.value = false; }
}
async function sendCode() {
  if (!validEmail(registerForm.email) || codeCooldown.value || submitting.value) return;
  submitting.value = true;
  try {
    await http({ method: "POST", url: "/api/account/sendCode", data: { email: registerForm.email.trim() } });
    codeCooldown.value = 60;
    cooldownTimer = setInterval(() => {
      codeCooldown.value--;
      if (!codeCooldown.value && cooldownTimer) clearInterval(cooldownTimer);
    }, 1000);
    ElMessage.success("验证码已发送");
  } catch (error) { ElMessage.error(formatAccountError(error, "发送验证码失败")); }
  finally { submitting.value = false; }
}
async function submitRegister() {
  if (!registerReady.value || props.visible === false) return;
  submitting.value = true;
  try {
    await http({ method: "POST", url: "/api/account/register", data: {
      email: registerForm.email.trim(),
      password: registerForm.password, ...(config.value?.emailVerificationEnabled ? { code: registerForm.code.trim() } : {}),
    } });
    loginForm.email = registerForm.email.trim();
    loginForm.password = registerForm.password;
    authTab.value = "login";
    Object.assign(registerForm, { password: "", confirmPassword: "", code: "" });
    ElMessage.success("注册成功，请登录");
  } catch (error) { ElMessage.error(formatAccountError(error, "注册失败")); }
  finally { submitting.value = false; }
}
async function logout() {
  nextNewApiAccountRequestGeneration();
  submitting.value = true;
  try {
    await http({ method: "POST", url: "/api/account/logout" });
    nextNewApiAccountRequestGeneration();
    account.value = null;
    loginForm.password = "";
    ElMessage.success("已退出登录");
  } catch (error) {
    try {
      const current = await http<NewApiUser | null>({ method: "GET", url: "/api/account/session" });
      if (!current) {
        nextNewApiAccountRequestGeneration();
        account.value = null;
        loginForm.password = "";
        ElMessage.warning("已退出 Loomora Studio，账号会话撤销失败");
        return;
      }
    } catch { /* retain the current account UI when the server cannot confirm logout */ }
    ElMessage.error(formatAccountError(error, "退出登录失败"));
  }
  finally { submitting.value = false; }
}
async function retryKey() {
  if (submitting.value || !account.value) return;
  const userId = account.value.id;
  const authVersion = getNewApiAuthVersion();
  const isCurrent = () => authVersion === getNewApiAuthVersion() && account.value?.id === userId;
  submitting.value = true;
  try {
    const result = await http<{ toonflowKeyStatus: NonNullable<NewApiUser["toonflowKeyStatus"]> }>({
      method: "POST", url: "/api/account/retryKey",
    });
    if (!isCurrent()) return;
    if (account.value) account.value.toonflowKeyStatus = result.toonflowKeyStatus;
    if (result.toonflowKeyStatus === "active") ElMessage.success("专属 API Key 已就绪");
    else ElMessage.warning("专属 API Key 状态暂未就绪，请重试");
  } catch (error) {
    if (!isCurrent()) return;
    if ((error as { status?: number }).status === 401) {
      nextNewApiAccountRequestGeneration();
      account.value = null;
      loginForm.password = "";
      ElMessage.warning("Loomora 登录已过期，请重新登录");
    } else ElMessage.error(formatAccountError(error, "开通失败"));
  }
  finally { submitting.value = false; }
}
onMounted(() => { if (!isRemoteConnection) void loadConfig(); });
watch(() => props.visible, visible => {
  if (visible && !isRemoteConnection) void refreshAccount();
}, { immediate: true });
onBeforeUnmount(() => { if (cooldownTimer) clearInterval(cooldownTimer); });
</script>

<style lang="scss" scoped>
.accountPanel { padding: 0 4px 24px; }
.signedIn { display: flex; align-items: center; gap: 14px; padding: 18px; border: 1px solid var(--el-border-color-light); border-radius: var(--ui-radius-large); background: var(--el-fill-color-extra-light); }
.signedIn img { width: 42px; height: 42px; object-fit: contain; }
.signedIn div { flex: 1; min-width: 0; }
.signedIn strong, .signedIn p { overflow-wrap: anywhere; }
.signedIn p { margin: 6px 0 0; color: var(--el-text-color-secondary); }
.authSection { display: grid; justify-items: center; }
.authContent { width: 100%; max-width: 480px; display: grid; gap: 22px; }
.authHeader { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.authLogo img { width: 40px; height: 40px; }
.authInfo { flex: 1; }
.authInfo h3, .authInfo p { margin: 0; }
.authInfo p { margin-top: 4px; color: var(--el-text-color-secondary); font-size: 13px; }
.authTabs {
  width: 100%;
  --el-segmented-bg-color: var(--loomora-canvas);
  --el-segmented-item-selected-bg-color: color-mix(in srgb, var(--el-color-primary) 8%, var(--loomora-surface-raised));
  --el-segmented-item-selected-color: var(--el-color-primary);
}
.authTabs :deep(.el-segmented__item) { min-height: 40px; }
.authTabs :deep(.el-segmented__item.is-selected) { font-weight: 600; }
.authTabs :deep(.el-segmented__item-selected) {
  border: 1px solid var(--el-color-primary);
  box-shadow: none;
}
.authForm { display: grid; gap: 16px; }
.authForm :deep(.el-input__wrapper), .authForm :deep(.el-input-number__wrapper) { min-height: 48px; padding-inline: 14px; }
.submitButton { width: 100%; min-height: 48px; }
.verificationRow, .authActions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; width: 100%; }
.verificationRow :deep(.el-button) { min-height: 48px; }
.authActions .backLink { min-height: 44px; padding-inline: 8px; }
.authActions .submitButton { flex: 1 1 160px; }
.verificationRow .el-input { flex: 1 1 180px; min-width: 0; }
.verificationHint { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; }
@media (max-width: 420px) {
  .verificationRow :deep(.el-button) { flex: 1 1 100%; }
}
</style>
