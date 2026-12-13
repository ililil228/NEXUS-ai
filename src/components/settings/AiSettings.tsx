import { useEffect, useState } from "react";
import type { AppSettings, ConnectionTestResult } from "../../types";
import { DEFAULT_SETTINGS, PROVIDER_OPTIONS } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, EyeIcon, EyeOffIcon, RefreshIcon, SaveIcon } from "../Icons";

interface Props {
  settings: AppSettings;
  onSaved: (settings: AppSettings) => void;
}

type Busy = "save" | "test" | "models" | null;
type Feedback = { kind: "success" | "error"; title: string; text: string } | null;

const PRESETS: Array<{ id: string; label: string; baseUrl: string; model: string }> = [
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "ollama", label: "Ollama", baseUrl: "http://localhost:11434/v1", model: "llama3.2" },
  { id: "lmstudio", label: "LM Studio", baseUrl: "http://localhost:1234/v1", model: "local-model" },
  { id: "llamacpp", label: "llama.cpp", baseUrl: "http://localhost:8080/v1", model: "local-model" },
];

function validate(form: AppSettings): string | null {
  const baseUrl = form.baseUrl.trim();
  if (!baseUrl) return "Укажите API Base URL.";
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "Base URL должен начинаться с http:// или https://.";
    }
  } catch {
    return "Некорректный Base URL. Пример: https://api.openai.com/v1";
  }
  if (!form.model.trim()) return "Укажите название модели.";
  if (!Number.isFinite(form.temperature) || form.temperature < 0 || form.temperature > 2) {
    return "Temperature должна быть от 0 до 2.";
  }
  if (!Number.isFinite(form.topP) || form.topP <= 0 || form.topP > 1) {
    return "Top-p должна быть больше 0 и не больше 1.";
  }
  if (!Number.isInteger(form.maxTokens) || form.maxTokens < 0 || form.maxTokens > 131072) {
    return "Max tokens должно быть целым числом от 0 до 131072 (0 — автоматически).";
  }
  return null;
}

export function AiSettings({ settings, onSaved }: Props) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [models, setModels] = useState<string[]>([]);

  useEffect(() => setForm(settings), [settings]);

  const dirty =
    form.baseUrl !== settings.baseUrl ||
    form.apiKey !== settings.apiKey ||
    form.model !== settings.model ||
    form.systemPrompt !== settings.systemPrompt ||
    form.temperature !== settings.temperature ||
    form.topP !== settings.topP ||
    form.maxTokens !== settings.maxTokens;

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function handleSave() {
    const error = validate(form);
    if (error) {
      setFeedback({ kind: "error", title: "Проверьте настройки", text: error });
      return;
    }
    setBusy("save");
    try {
      const saved = await nexusApi.saveSettings({
        ...form,
        baseUrl: form.baseUrl.trim().replace(/\/+$/, ""),
        model: form.model.trim(),
        apiKey: form.apiKey.trim(),
      });
      onSaved(saved);
      setFeedback({
        kind: "success",
        title: "Настройки сохранены",
        text: "Параметры записаны локально и будут загружены при следующем запуске.",
      });
    } catch (caught) {
      setFeedback({
        kind: "error",
        title: "Не удалось сохранить",
        text: caught instanceof Error ? caught.message : "Неизвестная ошибка.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleTest() {
    const error = validate(form);
    if (error) {
      setFeedback({ kind: "error", title: "Проверка не запущена", text: error });
      return;
    }
    setBusy("test");
    try {
      const result: ConnectionTestResult = await nexusApi.testConnection({
        ...form,
        baseUrl: form.baseUrl.trim().replace(/\/+$/, ""),
        model: form.model.trim(),
        apiKey: form.apiKey.trim(),
      });
      setFeedback({
        kind: result.ok ? "success" : "error",
        title: result.ok ? "Подключение работает" : "Подключение не удалось",
        text: [
          result.message,
          result.ok ? `Задержка: ${result.latencyMs} мс.` : "",
          result.modelCount != null ? `Доступно моделей: ${result.modelCount}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    } catch (caught) {
      setFeedback({
        kind: "error",
        title: "Ошибка проверки",
        text: caught instanceof Error ? caught.message : "Неизвестная ошибка.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleLoadModels() {
    const error = validate(form);
    if (error) {
      setFeedback({ kind: "error", title: "Список не загружен", text: error });
      return;
    }
    setBusy("models");
    try {
      const list = await nexusApi.listModels({
        ...form,
        baseUrl: form.baseUrl.trim().replace(/\/+$/, ""),
        model: form.model.trim(),
        apiKey: form.apiKey.trim(),
      });
      setModels(list);
      setFeedback({
        kind: "success",
        title: "Список моделей загружен",
        text: list.length
          ? `Доступно моделей: ${list.length}. Выберите нужную в поле «Модель».`
          : "Провайдер не вернул ни одной модели.",
      });
    } catch (caught) {
      setFeedback({
        kind: "error",
        title: "Не удалось получить модели",
        text: caught instanceof Error ? caught.message : "Неизвестная ошибка.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>AI-провайдер</h2>
            <p className="muted">
              NEXUS работает с любым API, совместимым с OpenAI Chat Completions.
            </p>
          </div>
          {dirty && <span className="badge badge-warning">Есть изменения</span>}
        </div>

        <div className="field">
          <label htmlFor="provider">Тип провайдера</label>
          <select
            id="provider"
            value={form.provider}
            onChange={(event) =>
              update("provider", event.target.value as AppSettings["provider"])
            }
          >
            {PROVIDER_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="field-hint">{PROVIDER_OPTIONS[0]?.hint}.</span>
        </div>

        <div className="field">
          <label>Быстрый выбор провайдера</label>
          <div className="workflow-toolbar">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setForm((current) => ({
                    ...current,
                    baseUrl: preset.baseUrl,
                    model: preset.model,
                    provider: "openai-compatible",
                  }));
                  setFeedback(null);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <span className="field-hint">
            Подставит адрес и модель. Для локальных серверов API Key можно оставить пустым.
          </span>
        </div>

        <div className="field">
          <label htmlFor="base-url">API Base URL</label>
          <input
            id="base-url"
            type="url"
            value={form.baseUrl}
            onChange={(event) => update("baseUrl", event.target.value)}
            placeholder="https://api.openai.com/v1"
            spellCheck={false}
            autoComplete="off"
          />
          <span className="field-hint">
            Эндпоинты /chat/completions и /models добавляются автоматически.
          </span>
        </div>

        <div className="field">
          <label htmlFor="api-key">API Key</label>
          <div className="input-with-action">
            <input
              id="api-key"
              type={showKey ? "text" : "password"}
              value={form.apiKey}
              onChange={(event) => update("apiKey", event.target.value)}
              placeholder="sk-…"
              spellCheck={false}
              autoComplete="off"
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowKey((value) => !value)}
              aria-label={showKey ? "Скрыть API Key" : "Показать API Key"}
            >
              {showKey ? <EyeOffIcon width={18} height={18} /> : <EyeIcon width={18} height={18} />}
            </button>
          </div>
          <span className="field-hint">
            Для локальных провайдеров (Ollama, LM Studio) поле можно оставить пустым.
          </span>
        </div>

        <div className="field">
          <label htmlFor="model">Модель</label>
          <div className="input-with-action">
            <input
              id="model"
              list="ai-models"
              value={form.model}
              onChange={(event) => update("model", event.target.value)}
              placeholder="gpt-4o-mini"
              spellCheck={false}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => void handleLoadModels()}
              aria-label="Загрузить список моделей"
              disabled={busy !== null}
            >
              <RefreshIcon width={18} height={18} />
            </button>
          </div>
          <datalist id="ai-models">
            {models.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
          <span className="field-hint">
            Нажмите ↻, чтобы получить список моделей от провайдера.
          </span>
        </div>

        <div className="field-grid">
          <div className="field">
            <label htmlFor="temperature">Temperature</label>
            <input
              id="temperature"
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={form.temperature}
              onChange={(event) => update("temperature", Number(event.target.value))}
            />
          </div>
          <div className="field">
            <label htmlFor="top-p">Top-p</label>
            <input
              id="top-p"
              type="number"
              min={0.01}
              max={1}
              step={0.05}
              value={form.topP}
              onChange={(event) => update("topP", Number(event.target.value))}
            />
          </div>
          <div className="field">
            <label htmlFor="max-tokens">Max tokens</label>
            <input
              id="max-tokens"
              type="number"
              min={0}
              max={131072}
              step={256}
              value={form.maxTokens}
              onChange={(event) => update("maxTokens", Math.max(0, Math.trunc(Number(event.target.value))))}
            />
            <span className="field-hint">0 — автоматически</span>
          </div>
        </div>

        <div className="field">
          <label htmlFor="system-prompt">
            Системный промпт <span className="optional">(необязательно)</span>
          </label>
          <textarea
            id="system-prompt"
            value={form.systemPrompt}
            onChange={(event) => update("systemPrompt", event.target.value)}
            placeholder="Например: отвечай кратко и по делу."
            rows={3}
          />
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>
            {feedback.kind === "success" ? (
              <CheckIcon width={18} height={18} />
            ) : (
              <AlertIcon width={18} height={18} />
            )}
            <div>
              <strong>{feedback.title}</strong>
              <p>{feedback.text}</p>
            </div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={busy !== null}>
            <SaveIcon width={17} height={17} />
            {busy === "save" ? "Сохранение…" : "Сохранить"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleTest()}
            disabled={busy !== null || !form.baseUrl.trim()}
          >
            <RefreshIcon width={17} height={17} />
            {busy === "test" ? "Проверка…" : "Проверить подключение"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setForm(DEFAULT_SETTINGS)} disabled={busy !== null}>
            Сбросить поля
          </button>
        </div>
      </div>
    </div>
  );
}
