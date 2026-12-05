<template>
  <div class="homeAccount" :class="{ collapsed }">
    <el-dropdown class="accountDropdown" trigger="click" placement="top-start" popperClass="homeAccountMenu" @command="handleCommand" @visibleChange="(opened: boolean) => { if (opened) void refreshBalance(true); }">
      <button class="accountTrigger" type="button" :aria-label="loggedIn ? '账号与余额' : '更多'" :title="loggedIn ? accountName : '更多'" aria-haspopup="menu">
        <span v-if="loggedIn" class="accountInfo">
          <span class="accountName">{{ accountName }}</span>
          <span v-if="showBalance" class="accountBalance" :title="balanceError || balanceText"><span>{{ publicWeb ? '余额' : '积分' }}</span><span>{{ publicWeb ? (balanceText || '—') : newApiQuotaText }}</span></span>
        </span>
        <icon-dots v-else class="moreIcon" :size="18" aria-hidden="true" />
        <span v-if="!loggedIn" class="moreLabel">更多</span>
        <icon-chevron-up v-if="loggedIn" class="accountChevron" :size="14" aria-hidden="true" />
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item class="accountMenuItem" :icon="IconSettings" command="settings">设置</el-dropdown-item>
          <el-dropdown-item v-if="loggedIn" class="accountMenuItem" :icon="IconLogout" command="logout" :disabled="loggingOut">退出登录</el-dropdown-item>
          <el-dropdown-item v-else-if="!isRemoteConnection" class="accountMenuItem" :icon="IconLogin" command="account">登录</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { IconLogin, IconLogout, IconSettings } from "@tabler/icons-vue";
import { translate } from "@toonflow/i18n/vue";
import type { NewApiUser } from "@toonflow/server/channel";
import http from "@/lib/http";
import { formatAccountError, refreshNewApiSession, newApiQuotaText, newApiAccountUser, nextNewApiAccountRequestGeneration } from "@/stores/settings";
import { currentUser, publicWeb } from "@/stores/multiTenant";
import { isRemoteConnection } from "@/lib/platform";

defineProps<{ collapsed: boolean }>();
const emit = defineEmits<{ openSettings: []; openAccount: []; openUpdate: []; openDeviceLink: [] }>();
const loggedIn = computed(() => publicWeb.value ? !!currentUser.value : !!newApiAccountUser.value);
const accountName = computed(() => (publicWeb.value ? currentUser.value?.userName : newApiAccountUser.value?.email) || translate("未登录"));
const showBalance = computed(() => loggedIn.value && (publicWeb.value ? currentUser.value?.role === "user" : !!newApiAccountUser.value));
const balanceText = ref("");
const balanceError = ref("");
const loggingOut = ref(false);
let controller: AbortController | undefined;
let lastAccountSyncAt = 0;

async function refreshBalance(force = false) {
  controller?.abort();
  if (!showBalance.value || document.hidden) return;
  if (!publicWeb.value) {
    if (isRemoteConnection) return;
    const now = Date.now();
    if (now - lastAccountSyncAt < (force ? 3000 : 15000)) return;
    lastAccountSyncAt = now;
    await refreshNewApiSession().catch(() => {});
    return;
  }
  const request = new AbortController();
  controller = request;
  balanceError.value = "";
  try {
    if (publicWeb.value) {
      const result = await http<{ wallets: { currency: "CNY" | "USD"; balance: string }[] }>({ method: "GET", url: "/api/multiTenant/user/balance", signal: request.signal });
      if (!request.signal.aborted) balanceText.value = result.wallets.map(wallet => `${wallet.balance} ${wallet.currency}`).join(" / ");
    }
  } catch (error) {
    if (!request.signal.aborted) balanceError.value = error instanceof Error ? error.message : translate("加载余额失败，请刷新重试");
  }
}

async function handleCommand(command: string) {
  if (command === "settings") emit("openSettings");
  if (command === "account") emit("openAccount");
  if (command !== "logout" || loggingOut.value) return;
  loggingOut.value = true;
  nextNewApiAccountRequestGeneration();
  try {
    if (publicWeb.value) {
      await http({ method: "POST", url: "/api/multiTenant/user/logout" });
      window.location.reload();
    } else {
      await http({ method: "POST", url: "/api/account/logout" });
      nextNewApiAccountRequestGeneration();
      newApiAccountUser.value = null;
      ElMessage.success("已退出登录");
    }
  } catch (error) {
    if (!publicWeb.value) {
      try {
        const current = await http<NewApiUser | null>({ method: "GET", url: "/api/account/session" });
        if (!current) {
          nextNewApiAccountRequestGeneration();
          newApiAccountUser.value = null;
          ElMessage.warning("已退出 Loomora Studio，账号会话撤销失败");
          return;
        }
      } catch { /* keep the account visible when logout status cannot be confirmed */ }
    }
    ElMessage.error(publicWeb.value ? (error instanceof Error ? error.message : translate("退出登录失败")) : formatAccountError(error, translate("退出登录失败")));
  } finally {
    loggingOut.value = false;
  }
}

const syncVisibleBalance = () => { void refreshBalance(false); };
watch([publicWeb, currentUser, () => newApiAccountUser.value?.id], () => {
  controller?.abort();
  balanceText.value = "";
  balanceError.value = "";
  void refreshBalance(false);
}, { immediate: true, flush: "sync" });
window.addEventListener("focus", syncVisibleBalance);
document.addEventListener("visibilitychange", syncVisibleBalance);
onBeforeUnmount(() => {
  controller?.abort();
  window.removeEventListener("focus", syncVisibleBalance);
  document.removeEventListener("visibilitychange", syncVisibleBalance);
});
</script>

<style lang="scss" scoped>
.homeAccount {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;

  .accountDropdown { flex: 1; min-width: 0; }

  .accountTrigger {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
    min-height: 48px;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius);
    background: transparent;
    color: var(--el-text-color-primary);
    font: inherit;
    font-size: 13px;
    text-align: start;
    cursor: pointer;

    .accountInfo {
      display: grid;
      flex: 1;
      min-width: 0;
      gap: 4px;

      .accountName { min-width: 0; overflow: hidden; font-size: 14px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
      .accountBalance { display: flex; align-items: baseline; gap: 6px; min-width: 0; color: var(--el-text-color-secondary); font-size: 12px; font-variant-numeric: tabular-nums; span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
    }
    .accountChevron, .moreIcon { flex-shrink: 0; color: var(--el-text-color-secondary); }
    .moreLabel { color: var(--el-text-color-regular); font-size: 14px; }
    &:hover { background: var(--el-fill-color-light); }
    &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
  }


  &.collapsed {
    flex-direction: column;

    .accountDropdown { width: 100%; }
    .accountTrigger {
      justify-content: center;
      min-height: 42px;
      padding: 0;
      .accountInfo, .moreLabel { display: none; }
    }
  }

  @media (max-width: 900px) {
    flex-direction: column;

    .accountDropdown { width: 100%; }
    .accountTrigger {
      justify-content: center;
      min-height: 42px;
      padding: 0;
      .accountInfo, .moreLabel { display: none; }
    }
  }
}
</style>

<style lang="scss">
.homeAccountMenu {
  min-width: 216px;
  max-width: calc(100vw - 24px);

  .el-dropdown-menu { padding: 6px; }

  .accountMenuItem {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    padding: 8px 12px;
    border-radius: var(--ui-radius);
    font-size: 14px;

    > .el-icon { margin-right: 0; }
  }
}
</style>
