import { useEffect, useState } from "react";
import type { AppConfig, SyncConfig } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, RefreshIcon, SaveIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

export function SyncSettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<SyncConfig>(config.sync);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => setForm(config.sync), [config.sync]);

  function update<K extends keyof SyncConfig>(key: K, value: SyncConfig[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function save() {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await nexusApi.saveConfig({ ...config, sync: form });
      onConfigChange(updated);
      setFeedback({ kind: "success", text: "Настройки синхронизации сохранены." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось сохранить настройки.",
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
            <h2>Синхронизация</h2>
            <p className="muted">Обмен общей памятью между Windows-приложением и агентом Home Assistant.</p>
          </div>
          <span className={`badge ${form.enabled ? "badge-success" : "badge-muted"}`}>
            {form.enabled ? "включена" : "выключена"}
          </span>
        </div>

        <div className="inline-notice notice-block">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>Транспорт синхронизации — Memory Bridge.</strong>
            <p>
              Память читается и записывается через bridge в разделе «Общая память». Фоновый
              планировщик в этой версии не запускается: обмен выполняется по запросу, поэтому
              статус всегда соответствует реальному подключению.
            </p>
          </div>
        </div>

        <div className="check-row">
          <label>
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => update("enabled", event.target.checked)}
            />
            Разрешить синхронизацию общей памяти
          </label>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="sync-provider">Провайдер</label>
            <select
              id="sync-provider"
              value={form.provider}
              onChange={(event) => update("provider", event.target.value)}
            >
              <option value="memory-bridge">Memory Bridge</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="sync-interval">Интервал, сек</label>
            <input
              id="sync-interval"
              type="number"
              min={30}
              value={form.intervalSecs}
              onChange={(event) => update("intervalSecs", Number(event.target.value))}
            />
            <span className="field-hint">Используется как рекомендуемый интервал для bridge.</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="sync-endpoint">Endpoint bridge (необязательно)</label>
          <input
            id="sync-endpoint"
            value={form.endpoint}
            onChange={(event) => update("endpoint", event.target.value)}
            placeholder="http://homeassistant.local:8099"
            spellCheck={false}
          />
          <span className="field-hint">
            Если пусто, используется URL из раздела «Общая память».
          </span>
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
          <span className="muted small">
            <RefreshIcon width={13} height={13} /> Синхронизация по кнопке — в разделе памяти.
          </span>
        </div>
      </div>
    </div>
  );
}
