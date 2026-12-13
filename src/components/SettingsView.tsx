import { useState } from "react";
import type { AppConfig, AppInfo, AppSettings } from "../types";
import { AiSettings } from "./settings/AiSettings";
import { CharacterSettings } from "./settings/CharacterSettings";
import { GeneralSettings } from "./settings/GeneralSettings";
import { HomeAssistantSettings } from "./settings/HomeAssistantSettings";
import { MemorySettings } from "./settings/MemorySettings";
import { SecuritySettings } from "./settings/SecuritySettings";
import { SyncSettings } from "./settings/SyncSettings";
import { VoiceSettings } from "./settings/VoiceSettings";
import { WidgetSettings } from "./settings/WidgetSettings";
import { WorkflowSettings } from "./settings/WorkflowSettings";
import { DownloadManager } from "./settings/DownloadManager";
import { DependencyManager } from "./settings/DependencyManager";
import { CoreSettings } from "./settings/CoreSettings";
import { AppsManager } from "./settings/AppsManager";
import { McpView } from "./McpView";
import {
  HomeIcon,
  MemoryIcon,
  MicIcon,
  PlayIcon,
  PlugIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldIcon,
  SparkIcon,
  UsersIcon,
} from "./Icons";

export type SettingsTab =
  | "widget"
  | "workflows"
  | "models"
  | "apps"
  | "downloads"
  | "general"
  | "ai"
  | "stt"
  | "tts"
  | "characters"
  | "mcp"
  | "ha"
  | "memory"
  | "sync"
  | "security"
  | "core";

interface SettingsViewProps {
  settings: AppSettings;
  config: AppConfig;
  appInfo: AppInfo | null;
  initialTab?: SettingsTab;
  onSettingsSaved: (settings: AppSettings) => void;
  onConfigChange: (config: AppConfig) => void;
}

const TABS: Array<{
  id: SettingsTab;
  label: string;
  hint: string;
  icon: typeof SettingsIcon;
}> = [
  { id: "widget", label: "Виджет и тема", hint: "Акрил, прозрачность, цвет", icon: SettingsIcon },
  { id: "workflows", label: "Сценарии", hint: "Редактор действий из узлов", icon: RefreshIcon },
  { id: "models", label: "Модели", hint: "Whisper, Silero, зависимости", icon: SparkIcon },
  { id: "apps", label: "Программы", hint: "Скан меню «Пуск» и запуск", icon: UsersIcon },
  { id: "downloads", label: "Загрузки", hint: "Файлы по ссылке", icon: SettingsIcon },
  { id: "general", label: "Основные", hint: "Версия и хранение", icon: SettingsIcon },
  { id: "ai", label: "AI-провайдеры", hint: "Модель и подключение", icon: SparkIcon },
  { id: "stt", label: "Голос и STT", hint: "Микрофон и распознавание", icon: MicIcon },
  { id: "tts", label: "TTS", hint: "Озвучивание ответов", icon: PlayIcon },
  { id: "characters", label: "Персонажи", hint: "Характер, голос, история", icon: UsersIcon },
  { id: "mcp", label: "MCP", hint: "Серверы и инструменты", icon: PlugIcon },
  { id: "ha", label: "Home Assistant", hint: "Устройства и сервисы", icon: HomeIcon },
  { id: "memory", label: "Общая память", hint: "Три Markdown-файла", icon: MemoryIcon },
  { id: "sync", label: "Синхронизация", hint: "Memory Bridge", icon: RefreshIcon },
  { id: "security", label: "Безопасность", hint: "Подтверждения и секреты", icon: ShieldIcon },
  { id: "core", label: "NEXUS Core", hint: "Единое ядро и API", icon: PlugIcon },
];

export function SettingsView({
  settings,
  config,
  appInfo,
  initialTab = "general",
  onSettingsSaved,
  onConfigChange,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const active = TABS.find((item) => item.id === tab) ?? TABS[0];

  return (
    <section className="view settings-view">
      <header className="view-header">
        <div>
          <h1>Настройки</h1>
          <p className="muted">Единый центр управления NEXUS</p>
        </div>
        <span className="badge badge-muted">{TABS.length} разделов</span>
      </header>

      <div className="settings-layout">
        <nav className="settings-tabs" aria-label="Разделы настроек">
          {TABS.map(({ id, label, hint, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`settings-tab${tab === id ? " active" : ""}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              <Icon width={18} height={18} />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </nav>

        <div className="settings-content">
          <div className="settings-content-head">
            <div>
              <h2>{active.label}</h2>
              <p className="muted">{active.hint}</p>
            </div>
          </div>

          <div className="settings-content-scroll">
            {tab === "widget" && <WidgetSettings config={config} onConfigChange={onConfigChange} />}
            {tab === "workflows" && <WorkflowSettings config={config} onConfigChange={onConfigChange} />}
            {tab === "models" && <DependencyManager />}
            {tab === "apps" && <AppsManager />}
            {tab === "downloads" && <DownloadManager />}
            {tab === "general" && (
              <GeneralSettings settings={settings} config={config} appInfo={appInfo} />
            )}
            {tab === "ai" && <AiSettings settings={settings} onSaved={onSettingsSaved} />}
            {tab === "stt" && (
              <VoiceSettings config={config} onConfigChange={onConfigChange} section="stt" />
            )}
            {tab === "tts" && (
              <VoiceSettings config={config} onConfigChange={onConfigChange} section="tts" />
            )}
            {tab === "characters" && (
              <CharacterSettings config={config} onConfigChange={onConfigChange} />
            )}
            {tab === "mcp" && <McpView embedded />}
            {tab === "ha" && (
              <HomeAssistantSettings config={config} onConfigChange={onConfigChange} />
            )}
            {tab === "memory" && (
              <MemorySettings config={config} onConfigChange={onConfigChange} />
            )}
            {tab === "sync" && (
              <SyncSettings config={config} onConfigChange={onConfigChange} />
            )}
            {tab === "security" && (
              <SecuritySettings config={config} onConfigChange={onConfigChange} />
            )}
            {tab === "core" && (
              <CoreSettings config={config} onConfigChange={onConfigChange} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
