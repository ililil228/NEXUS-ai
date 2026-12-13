import { useCallback, useEffect, useState } from "react";
import type { AppConfig, MemoryConfig, MemoryFile, MemorySnapshot } from "../../types";
import { MEMORY_FILE_META } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, MemoryIcon, RefreshIcon, SaveIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

function sortFiles(files: MemoryFile[]): MemoryFile[] {
  const order = Object.keys(MEMORY_FILE_META);
  return [...files].sort((left, right) => order.indexOf(left.name) - order.indexOf(right.name));
}

export function MemorySettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<MemoryConfig>(config.memory);
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null);
  const [selected, setSelected] = useState("chat_summaries.md");
  const [content, setContent] = useState("");
  const [version, setVersion] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async (file?: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const result = await nexusApi.getMemory();
      setSnapshot(result);
      const name = file ?? selected;
      const target = result.files.find((item) => item.name === name) ?? result.files[0];
      if (target) {
        setSelected(target.name);
        setContent(target.content);
        setVersion(target.version);
        setDirty(false);
      }
      if (result.error) {
        setFeedback({ kind: "error", text: result.error });
      }
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось загрузить память.",
      });
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    setForm(config.memory);
  }, [config.memory]);

  useEffect(() => {
    void load();
    // Загрузка выполняется один раз при открытии раздела.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(file: MemoryFile) {
    if (dirty && !window.confirm("Несохранённые изменения будут потеряны. Продолжить?")) {
      return;
    }
    setSelected(file.name);
    setContent(file.content);
    setVersion(file.version);
    setDirty(false);
    setFeedback(null);
  }

  function update<K extends keyof MemoryConfig>(key: K, value: MemoryConfig[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFeedback(null);
  }

  async function saveSettings() {
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await nexusApi.saveConfig({ ...config, memory: form });
      onConfigChange(updated);
      await load(selected);
      setFeedback({ kind: "success", text: "Настройки памяти сохранены." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось сохранить настройки памяти.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveFile() {
    if (!selected) return;
    setSaving(true);
    setFeedback(null);
    try {
      const file = await nexusApi.saveMemoryFile(selected, content, version);
      setVersion(file.version);
      setDirty(false);
      const result = await nexusApi.getMemory();
      setSnapshot(result);
      setFeedback({ kind: "success", text: `Файл ${selected} сохранён. Резервная копия создана.` });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось сохранить файл памяти.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function checkBridge() {
    setSaving(true);
    setFeedback(null);
    setHealth(null);
    try {
      setHealth(await nexusApi.memoryBridgeHealth());
      setFeedback({ kind: "success", text: "Memory Bridge доступен." });
      await load(selected);
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Memory Bridge недоступен.",
      });
    } finally {
      setSaving(false);
    }
  }

  const files = snapshot ? sortFiles(snapshot.files) : [];
  const selectedFile = files.find((file) => file.name === selected);
  const meta = MEMORY_FILE_META[selected];

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Общая память</h2>
            <p className="muted">
              Ровно три Markdown-файла. Читают и обновляют NEXUS и агент Home Assistant.
            </p>
          </div>
          <span className={`badge ${snapshot?.mode === "bridge" ? "badge-warning" : "badge-success"}`}>
            {snapshot?.mode === "bridge"
              ? snapshot.bridgeAvailable
                ? "Memory Bridge"
                : "Bridge недоступен"
              : "локальный режим"}
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="memory-mode">Режим хранения</label>
            <select
              id="memory-mode"
              value={form.mode}
              onChange={(event) => update("mode", event.target.value as MemoryConfig["mode"])}
            >
              <option value="local">Локальные файлы Windows</option>
              <option value="bridge">Общий Memory Bridge</option>
            </select>
            <span className="field-hint">
              Bridge нужен, чтобы Windows и Home Assistant работали с одними файлами.
            </span>
          </div>
          <div className="field">
            <label htmlFor="memory-max">Лимит контекста, символов</label>
            <input
              id="memory-max"
              type="number"
              min={1000}
              max={50000}
              value={form.maxChars}
              onChange={(event) => update("maxChars", Number(event.target.value))}
            />
          </div>
        </div>

        {form.mode === "bridge" && (
          <div className="form-row">
            <div className="field">
              <label htmlFor="memory-bridge-url">URL Memory Bridge</label>
              <input
                id="memory-bridge-url"
                value={form.bridgeUrl}
                onChange={(event) => update("bridgeUrl", event.target.value)}
                placeholder="http://homeassistant.local:8099"
                spellCheck={false}
              />
            </div>
            <div className="field">
              <label htmlFor="memory-bridge-token">Токен доступа</label>
              <input
                id="memory-bridge-token"
                type="password"
                value={form.bridgeToken}
                onChange={(event) => update("bridgeToken", event.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        )}

        <div className="check-row">
          <label>
            <input
              type="checkbox"
              checked={form.useInChat}
              onChange={(event) => update("useInChat", event.target.checked)}
            />
            Передавать память и профиль в контекст чата
          </label>
        </div>

        <div className="profile-block">
          <div className="profile-head">
            <div>
              <strong>Профиль пользователя</strong>
              <p className="muted small">
                Характер и увлечения добавляются в системный промпт. Не пишите сюда секреты и пароли.
              </p>
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="profile-name">Как к вам обращаться</label>
              <input
                id="profile-name"
                value={form.userName}
                onChange={(event) => update("userName", event.target.value)}
                placeholder="Имя или ник"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="profile-traits">Характер и стиль общения</label>
              <textarea
                id="profile-traits"
                rows={3}
                value={form.userTraits}
                onChange={(event) => update("userTraits", event.target.value)}
                placeholder="Например: ценю краткость, не люблю лишние вопросы, отвечаю по делу."
              />
            </div>
            <div className="field">
              <label htmlFor="profile-interests">Увлечения и темы</label>
              <textarea
                id="profile-interests"
                rows={3}
                value={form.userInterests}
                onChange={(event) => update("userInterests", event.target.value)}
                placeholder="Например: электроника, ESP32, автомобили, музыка, 3D-печать."
              />
            </div>
          </div>
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>
            {feedback.kind === "error" ? <AlertIcon width={18} height={18} /> : <CheckIcon width={18} height={18} />}
            <div><p>{feedback.text}</p></div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void saveSettings()} disabled={saving}>
            <SaveIcon width={16} height={16} />
            {saving ? "Сохранение…" : "Сохранить настройки памяти"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void load(selected)} disabled={loading || saving}>
            <RefreshIcon width={16} height={16} />
            Перезагрузить
          </button>
          {form.mode === "bridge" && (
            <button type="button" className="btn btn-secondary" onClick={() => void checkBridge()} disabled={saving}>
              Проверить bridge
            </button>
          )}
        </div>
        {health && <p className="muted small">{health}</p>}
      </div>

      {snapshot?.error && (
        <div className="feedback error" role="alert">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>Memory Bridge недоступен</strong>
            <p>{snapshot.error} Показаны локальные файлы.</p>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Файлы памяти</h2>
            <p className="muted">Факты и предпочтения, без полных переписок и секретов.</p>
          </div>
          <MemoryIcon width={22} height={22} />
        </div>

        <div className="memory-tabs">
          {files.map((file) => {
            const fileMeta = MEMORY_FILE_META[file.name];
            return (
              <button
                key={file.name}
                type="button"
                className={`memory-tab${file.name === selected ? " active" : ""}`}
                onClick={() => pick(file)}
              >
                <strong>{fileMeta?.title ?? file.name}</strong>
                <span>{file.content.length.toLocaleString("ru-RU")} симв.</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <p className="muted">Загрузка памяти…</p>
        ) : (
          <>
            <div className="memory-editor-head">
              <div>
                <strong>{meta?.title ?? selected}</strong>
                <p className="muted small">{meta?.hint}</p>
              </div>
              <span className="badge badge-muted">{selected}</span>
            </div>
            <textarea
              className="memory-editor"
              value={content}
              onChange={(event) => {
                setContent(event.target.value);
                setDirty(true);
              }}
              rows={16}
              spellCheck={false}
              aria-label={`Содержимое ${selected}`}
            />
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void saveFile()}
                disabled={saving || !dirty || !selectedFile}
              >
                <SaveIcon width={16} height={16} />
                {saving ? "Сохранение…" : "Сохранить файл"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  if (selectedFile) {
                    setContent(selectedFile.content);
                    setVersion(selectedFile.version);
                    setDirty(false);
                  }
                }}
                disabled={!dirty}
              >
                Отменить изменения
              </button>
              <span className="muted small">
                Версия {version || "—"} · резервные копии: 10 последних
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
