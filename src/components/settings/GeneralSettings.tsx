import type { AppConfig, AppInfo, AppSettings } from "../../types";
import { CheckIcon, SettingsIcon } from "../Icons";

interface Props {
  settings: AppSettings;
  config: AppConfig;
  appInfo: AppInfo | null;
}

export function GeneralSettings({ settings, config, appInfo }: Props) {
  const enabledServers = config.characters.length;
  const voiceEnabled = config.voice.tts.enabled || config.voice.stt.enabled;

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>О приложении</h2>
            <p className="muted">Основные сведения о локальной установке NEXUS.</p>
          </div>
          <SettingsIcon width={22} height={22} />
        </div>
        <div className="info-grid">
          <div>
            <span className="info-label">Версия</span>
            <strong>{appInfo?.version ?? "0.1.0"}</strong>
          </div>
          <div>
            <span className="info-label">Платформа</span>
            <strong>{appInfo?.platform ?? "Windows"}</strong>
          </div>
          <div>
            <span className="info-label">AI-модель</span>
            <strong>{settings.model || "не выбрана"}</strong>
          </div>
          <div>
            <span className="info-label">Персонажи</span>
            <strong>{enabledServers}</strong>
          </div>
          <div>
            <span className="info-label">Голос</span>
            <strong>{voiceEnabled ? "настроен" : "выключен"}</strong>
          </div>
          <div>
            <span className="info-label">Home Assistant</span>
            <strong>{config.homeAssistant.enabled ? "включён" : "выключен"}</strong>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Хранение данных</h2>
            <p className="muted">Всё хранится локально и не отправляется в NEXUS-облако.</p>
          </div>
        </div>
        <ul className="plain-list">
          <li>
            Каталог настроек: <code>%APPDATA%\com.nexus.desktop\</code>.
          </li>
          <li>
            Настройки AI и MCP — отдельные JSON-файлы с атомарной записью и резервной копией.
          </li>
          <li>
            Общая память — три Markdown-файла в подкаталоге <code>memory</code>, резервные
            копии хранятся в <code>memory\backups</code>.
          </li>
          <li>
            API-ключи и токены сохраняются в локальных JSON-файлах в открытом виде. Не
            используйте общий компьютер с недоверенными пользователями.
          </li>
        </ul>
      </div>

      <div className="card subtle">
        <div className="card-header">
          <div>
            <h2>Принципы работы</h2>
            <p className="muted">Никаких имитаций: недоступные функции показывают честный статус.</p>
          </div>
        </div>
        <div className="feature-list">
          <span><CheckIcon width={15} height={15} /> Реальные HTTP-запросы к AI</span>
          <span><CheckIcon width={15} height={15} /> Реальный MCP stdio/HTTP</span>
          <span><CheckIcon width={15} height={15} /> Проверка Home Assistant</span>
          <span><CheckIcon width={15} height={15} /> Общая память с версиями</span>
        </div>
      </div>
    </div>
  );
}
