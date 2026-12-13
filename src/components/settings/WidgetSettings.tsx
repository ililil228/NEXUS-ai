import { useEffect, useState } from "react";
import type { AppConfig, WidgetConfig } from "../../types";
import { nexusApi } from "../../services/nexus";
import { CheckIcon, SaveIcon, SparkIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

const THEMES: Array<{ id: string; label: string; hint: string }> = [
  { id: "system", label: "Системная", hint: "Тёмная база NEXUS по умолчанию." },
  { id: "liquid", label: "Liquid Glass", hint: "Прозрачное стекло, глубокий фон, крупные радиусы." },
  { id: "material-you", label: "Material You", hint: "Мягкие поверхности и лавандовый акцент Android." },
  { id: "oneui", label: "One UI", hint: "Светлый мобильный интерфейс Samsung." },
  { id: "ocean", label: "Ocean", hint: "Бирюзовый акцент на тёмном фоне." },
  { id: "violet", label: "Violet", hint: "Фиолетово-розовая палитра." },
  { id: "forest", label: "Forest", hint: "Зелёные спокойные оттенки." },
  { id: "sunset", label: "Sunset", hint: "Тёплый оранжевый закат." },
];

export function WidgetSettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<WidgetConfig>(config.widget);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setForm(config.widget), [config.widget]);

  async function save() {
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const updated = await nexusApi.saveConfig({
        ...config,
        widget: { ...form, alwaysOnTop: false },
      });
      onConfigChange(updated);
      setFeedback("Настройки сохранены. Главное окно не меняет размер.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось сохранить настройки.");
    } finally {
      setSaving(false);
    }
  }

  const update = <K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Виджет и внешний вид</h2>
            <p className="muted">
              Виджет — отдельное компактное окно поверх рабочего стола (в том числе через DeskBox).
              Основное окно NEXUS остаётся обычным и не закрепляется поверх других.
            </p>
          </div>
          <SparkIcon width={22} height={22} />
        </div>

        <div className="form-row">
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => update("enabled", event.target.checked)}
            />
            Виджет включён
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.acrylic}
              onChange={(event) => update("acrylic", event.target.checked)}
            />
            Акриловый фон
          </label>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="widget-opacity">Прозрачность: {Math.round(form.opacity * 100)}%</label>
            <input
              id="widget-opacity"
              type="range"
              min="0.65"
              max="1"
              step="0.01"
              value={form.opacity}
              onChange={(event) => update("opacity", Number(event.target.value))}
            />
            <span className="field-hint">Меньше процент — сильнее просвечивает рабочий стол.</span>
          </div>
          <div className="field">
            <label htmlFor="widget-mode">Режим при запуске</label>
            <select
              id="widget-mode"
              value={form.mode}
              onChange={(event) => update("mode", event.target.value as WidgetConfig["mode"])}
            >
              <option value="talk">Поговорить — NEXUS</option>
              <option value="work">Работа — OpenCode</option>
            </select>
            <span className="field-hint">«Работа» показывает статус OpenCode и задач.</span>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="widget-width">Ширина виджета</label>
            <input
              id="widget-width"
              type="number"
              min="260"
              max="900"
              value={form.width}
              onChange={(event) => update("width", Number(event.target.value))}
            />
          </div>
          <div className="field">
            <label htmlFor="widget-height">Высота виджета</label>
            <input
              id="widget-height"
              type="number"
              min="180"
              max="1000"
              value={form.height}
              onChange={(event) => update("height", Number(event.target.value))}
            />
          </div>
        </div>
        <p className="muted small">
          Размер применяется только к отдельному окну виджета. Кнопка сохранения больше не уменьшает
          главное окно.
        </p>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Стиль интерфейса</h2>
            <p className="muted">Выберите тему — она применяется ко всему NEXUS сразу после сохранения.</p>
          </div>
        </div>
        <div className="theme-grid">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={`theme-card${form.theme === theme.id ? " active" : ""}`}
              onClick={() => update("theme", theme.id)}
              aria-pressed={form.theme === theme.id}
            >
              <span className={`theme-preview theme-${theme.id}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <strong>{theme.label}</strong>
              <small>{theme.hint}</small>
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="widget-theme">Тема списком</label>
          <select
            id="widget-theme"
            value={form.theme}
            onChange={(event) => update("theme", event.target.value)}
          >
            {THEMES.map((theme) => (
              <option key={theme.id} value={theme.id}>
                {theme.label}
              </option>
            ))}
          </select>
          <span className="field-hint">
            Liquid Glass — стеклянные панели; Material You — мягкие поверхности; One UI — светлый
            мобильный стиль.
          </span>
        </div>

        {feedback && (
          <div className="feedback success">
            <CheckIcon width={18} height={18} />
            <p>{feedback}</p>
          </div>
        )}
        {error && <div className="feedback error"><p>{error}</p></div>}
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <SaveIcon width={16} height={16} />
            Сохранить внешний вид
          </button>
        </div>
      </div>
    </div>
  );
}
