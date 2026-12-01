import { ref, watchEffect } from "vue";
import { uiSettings } from "@/stores/settings";

export function registerAppearance() {
  const hostWindow = window as Window & {
    __electrobunSendToHost?: (message: { type: "appearance"; dark: boolean; backgroundColor: string; textColor: string }) => void;
  };
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const systemDark = ref(systemTheme.matches);
  const updateSystemTheme = (event: MediaQueryListEvent) => { systemDark.value = event.matches; };
  systemTheme.addEventListener("change", updateSystemTheme);
  const stop = watchEffect(() => {
    const { theme, primaryColor, fontScale, radius } = uiSettings.value;
    const dark = theme === "system" ? systemDark.value : theme === "dark";
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.setAttribute("theme-mode", dark ? "dark" : "light");
    root.style.colorScheme = dark ? "dark" : "light";
    root.style.fontSize = `${(16 * fontScale) / 100}px`;
    root.style.setProperty("--ui-radius", `${radius}px`);
    root.style.setProperty("--el-color-primary", primaryColor);
    for (let level = 1; level <= 9; level++) {
      root.style.setProperty(`--el-color-primary-light-${level}`,
        `color-mix(in srgb, ${primaryColor} ${100 - level * 10}%, ${dark ? "#292520" : "#fffaf3"})`);
    }
    root.style.setProperty("--el-color-primary-dark-2", `color-mix(in srgb, ${primaryColor} 80%, ${dark ? "#fff" : "#000"})`);
    root.style.setProperty("--loomora-surface", dark ? "#24211e" : "#f8f5ef");
    root.style.setProperty("--loomora-surface-raised", dark ? "#2e2a26" : "#fffdfa");
    root.style.setProperty("--loomora-canvas", dark ? "#1b1917" : "#eee9df");
    root.style.setProperty("--loomora-border", dark ? "#49413a" : "#e4ddd2");
    root.style.setProperty("--loomora-text", dark ? "#f4eee4" : "#2c2925");
    root.style.setProperty("--loomora-text-muted", dark ? "#b8aea2" : "#746e65");
    root.style.setProperty("--loomora-background-ink", dark ? "#dc8d70" : "#b85c3b");
    root.style.setProperty("--loomora-canvas-dot", dark ? "#70483d" : "#d7b6aa");
    if (window === window.top && hostWindow.__electrobunSendToHost) {
      const style = getComputedStyle(root);
      hostWindow.__electrobunSendToHost({
        type: "appearance",
        dark,
        backgroundColor: style.getPropertyValue("--el-bg-color").trim(),
        textColor: style.getPropertyValue("--el-text-color-primary").trim(),
      });
    }
  });
  return () => {
    stop();
    systemTheme.removeEventListener("change", updateSystemTheme);
  };
}
