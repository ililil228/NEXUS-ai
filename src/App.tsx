import { useCallback, useEffect, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { ChatView } from "./components/ChatView";
import { SettingsView } from "./components/SettingsView";
import { McpView } from "./components/McpView";
import { HomeAssistantView } from "./components/HomeAssistantView";
import { NexusCompanion } from "./components/NexusCompanion";
import { ExtensionsView } from "./components/ExtensionsView";
import { AlertIcon, RefreshIcon } from "./components/Icons";
import { nexusApi } from "./services/nexus";
import type { AppConfig, AppInfo, AppSettings, ViewId } from "./types";
import type { SettingsTab } from "./components/SettingsView";

export default function App() {
  const [view, setView] = useState<ViewId>("chat");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedSettings, loadedConfig, info] = await Promise.all([
        nexusApi.getSettings(),
        nexusApi.getConfig(),
        nexusApi.getAppInfo(),
      ]);
      setSettings(loadedSettings);
      setConfig({
        ...loadedConfig,
        widget: loadedConfig.widget ?? {
          enabled: true,
          alwaysOnTop: false,
          opacity: 0.94,
          acrylic: true,
          width: 1280,
          height: 820,
          mode: "talk",
          theme: "system",
        },
        workflows: loadedConfig.workflows ?? [],
        voice: {
          ...loadedConfig.voice,
          tts: {
          ...loadedConfig.voice.tts,
            emotion: loadedConfig.voice.tts.emotion ?? "neutral",
            emotionTags: loadedConfig.voice.tts.emotionTags ?? true,
          },
          stt: {
            ...loadedConfig.voice.stt,
            wakeWordEnabled: loadedConfig.voice.stt.wakeWordEnabled ?? false,
            wakeWord: loadedConfig.voice.stt.wakeWord ?? "nexus",
            wakeWordEngine: loadedConfig.voice.stt.wakeWordEngine ?? "off",
          },
        },
      });
      setAppInfo(info);
    } catch (caught) {
      setLoadError(
        caught instanceof Error ? caught.message : "Не удалось загрузить конфигурацию NEXUS.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (config?.widget) void nexusApi.configureWidgetWindow(config.widget);
  }, [config?.widget]);

  useEffect(() => {
    const theme = config?.widget?.theme;
    document.documentElement.dataset.theme = theme && theme !== "system" ? theme : "";
  }, [config?.widget?.theme]);

  if (loading) {
    return (
      <div className="fatal-screen">
        <div className="fatal-card">
          <div className="logo-pulse">N</div>
          <h1>Запуск NEXUS</h1>
          <p className="muted">Загрузка локальных настроек…</p>
        </div>
      </div>
    );
  }

  if (loadError || !settings || !config) {
    return (
      <div className="fatal-screen">
        <div className="fatal-card">
          <div className="fatal-icon">
            <AlertIcon width={24} height={24} />
          </div>
          <h1>NEXUS не может запуститься</h1>
          <p className="muted">{loadError ?? "Настройки недоступны."}</p>
          <p className="muted small">
            Убедитесь, что приложение запущено как NEXUS (Tauri). В обычном браузере
            Rust-команды недоступны.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            <RefreshIcon width={17} height={17} />
            Повторить
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar activeView={view} onNavigate={setView} appInfo={appInfo} />
      <main className="main">
        <ChatView
          settings={settings}
          config={config}
          onConfigChange={setConfig}
          onOpenSettings={(tab) => {
            setSettingsTab(tab ?? "general");
            setView("settings");
          }}
          hidden={view !== "chat"}
        />
        {view === "home" && config && (
          <HomeAssistantView config={config} onOpenSettings={() => {
            setSettingsTab("ha");
            setView("settings");
          }} />
        )}
        {view === "mcp" && <McpView />}
        {view === "extensions" && <ExtensionsView />}
        {view === "settings" && (
          <SettingsView
            settings={settings}
            config={config}
            appInfo={appInfo}
            initialTab={settingsTab}
            onSettingsSaved={setSettings}
            onConfigChange={setConfig}
          />
        )}
      </main>
      <NexusCompanion />
    </div>
  );
}
