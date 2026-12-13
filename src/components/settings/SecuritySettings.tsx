import { useEffect, useState } from "react";
import type { AppConfig, SecurityConfig } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, SaveIcon, ShieldIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

export function SecuritySettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<SecurityConfig>(config.security);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => setForm(config.security), [config.security]);

  function update<K extends keyof SecurityConfig>(key: K, value: SecurityConfig[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function save() {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await nexusApi.saveConfig({ ...config, security: form });
      onConfigChange(updated);
      setFeedback({ kind: "success", text: "Параметры безопасности сохранены." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось сохранить параметры.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Безопасность и подтверждения</h2>
            <p className="muted">Опасные действия требуют явного согласия пользователя.</p>
          </div>
          <ShieldIcon width={22} height={22} />
        </div>

        <div className="security-list">
          <label className="security-option">
            <input
              type="checkbox"
              checked={form.confirmTools}
              onChange={(event) => update("confirmTools", event.target.checked)}
            />
            <div>
              <strong>Подтверждать вызов инструментов MCP</strong>
              <p className="muted small">
                Инструменты без пометки read-only или с destructiveHint требуют подтверждения.
              </p>
            </div>
          </label>
          <label className="security-option">
            <input
              type="checkbox"
              checked={form.confirmHomeAssistant}
              onChange={(event) => update("confirmHomeAssistant", event.target.checked)}
            />
            <div>
              <strong>Подтверждать критичные действия Home Assistant</strong>
              <p className="muted small">
                Замки, двери, шторы, клапаны и тревоги. Дополнительно учитывается настройка HA.
              </p>
            </div>
          </label>
          <label className="security-option">
            <input
              type="checkbox"
              checked={form.redactLogs}
              onChange={(event) => update("redactLogs", event.target.checked)}
            />
            <div>
              <strong>Скрывать секреты в логах MCP</strong>
              <p className="muted small">
                Значения переменных с TOKEN, KEY, SECRET, PASSWORD и AUTH всегда заменяются
                в журналах. Настройка фиксирует это намерение для будущих экспортов.
              </p>
            </div>
          </label>
        </div>

        <div className="inline-notice notice-block">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>Секреты хранятся локально.</strong>
            <p>
              Ключи AI, токен Home Assistant и токен Memory Bridge записываются в локальные
              JSON-файлы. Приложение не выводит их в интерфейс списков и не отправляет третьим
              сторонам, кроме выбранных вами сервисов.
            </p>
          </div>
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`}>
            {feedback.kind === "success" ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
            <div><p>{feedback.text}</p></div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <SaveIcon width={16} height={16} />
            {saving ? "Сохранение…" : "Сохранить"}
          </button>
        </div>
      </div>
    </div>
  );
}
