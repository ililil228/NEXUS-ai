import { useEffect, useState } from "react";
import type { AppConfig, Character } from "../../types";
import { nexusApi } from "../../services/nexus";
import { listSystemVoices, speakText } from "../../services/voice";
import { AlertIcon, CheckIcon, PlayIcon, PlusIcon, SaveIcon, TrashIcon, UsersIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

const emptyCharacter: Character = {
  id: "",
  name: "",
  systemPrompt: "",
  model: "",
  ttsProvider: "",
  ttsVoice: "",
  ttsSpeed: 1,
  ttsVolume: 1,
  autoSpeak: false,
  createdAt: 0,
};

const CHARACTER_PRESETS = [
  {
    id: "focus",
    label: "Фокус",
    prompt: "Ты спокойный помощник для работы. Отвечай кратко, выделяй следующий шаг и риски.",
  },
  {
    id: "friendly",
    label: "Собеседник",
    prompt: "Ты доброжелательный собеседник. Поддерживай разговор, но не выдумывай факты.",
  },
  {
    id: "precise",
    label: "Точный",
    prompt: "Отвечай ясно и проверяемо. Отделяй установленные факты от предположений; если данных недостаточно, скажи об этом.",
  },
];

export function CharacterSettings({ config, onConfigChange }: Props) {
  const [editing, setEditing] = useState<Character | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    void listSystemVoices().then(setVoices);
  }, []);

  function startNew() {
    setEditing({ ...emptyCharacter, name: "Новый помощник" });
    setFeedback(null);
  }

  function update<K extends keyof Character>(key: K, value: Character[K]) {
    if (editing) setEditing({ ...editing, [key]: value });
  }

  async function save() {
    if (!editing) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await nexusApi.upsertCharacter(editing);
      onConfigChange(updated);
      const saved =
        updated.characters.find((character) =>
          editing.id ? character.id === editing.id : character.name === editing.name,
        ) ?? null;
      setEditing(saved);
      setFeedback({ kind: "success", text: "Персонаж сохранён." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось сохранить персонажа.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(character: Character) {
    if (!window.confirm(`Удалить персонажа «${character.name}» и его историю?`)) return;
    setBusy(true);
    try {
      const updated = await nexusApi.deleteCharacter(character.id);
      onConfigChange(updated);
      if (editing?.id === character.id) setEditing(null);
      setFeedback({ kind: "success", text: "Персонаж удалён." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось удалить персонажа.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function activate(character: Character) {
    try {
      const updated = await nexusApi.setActiveCharacter(character.id);
      onConfigChange(updated);
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось выбрать персонажа.",
      });
    }
  }

  async function testVoice() {
    if (!editing || !config.voice.tts.enabled) {
      setFeedback({ kind: "error", text: "Сначала включите TTS и сохраните голосовые настройки." });
      return;
    }
    try {
      await speakText(`Привет! Меня зовут ${editing.name || "помощник"}.`, config.voice.tts, editing);
      setFeedback({ kind: "success", text: "Голос персонажа воспроизведён." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось воспроизвести голос.",
      });
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Персонажи и помощники</h2>
            <p className="muted">
              У каждого персонажа своя инструкция, модель, голос и история диалогов.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={startNew}>
            <PlusIcon width={16} height={16} />
            Новый персонаж
          </button>
        </div>

        <ul className="character-list">
          {config.characters.map((character) => (
            <li key={character.id} className={character.id === config.activeCharacterId ? "active" : ""}>
              <div className="character-avatar">{character.name.slice(0, 1).toUpperCase()}</div>
              <div className="character-main">
                <strong>{character.name}</strong>
                <span className="muted small">
                  {character.model || "модель по умолчанию"} ·{" "}
                  {(config.chatHistories[character.id] ?? []).length} сообщений
                </span>
              </div>
              <div className="character-actions">
                {character.id === config.activeCharacterId ? (
                  <span className="badge badge-success">активен</span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void activate(character)}>
                    Выбрать
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(character)}>
                  Изменить
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => void remove(character)}
                  disabled={busy || config.characters.length <= 1}
                  title="Удалить персонажа"
                  aria-label={`Удалить ${character.name}`}
                >
                  <TrashIcon width={16} height={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {editing && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2>{editing.id ? "Редактирование персонажа" : "Новый персонаж"}</h2>
              <p className="muted">Пустые поля наследуют глобальные настройки.</p>
            </div>
            <UsersIcon width={22} height={22} />
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="char-name">Имя</label>
              <input
                id="char-name"
                value={editing.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="Например, Ассистент"
              />
            </div>
            <div className="field">
              <label htmlFor="char-model">AI-модель</label>
              <input
                id="char-model"
                value={editing.model}
                onChange={(event) => update("model", event.target.value)}
                placeholder="Пусто — глобальная модель"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="field">
            <label>Стиль общения</label>
            <div className="workflow-toolbar">
              {CHARACTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => update("systemPrompt", preset.prompt)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <span className="field-hint">Пресет заменит системную инструкцию ниже.</span>
          </div>

          <div className="field">
            <label htmlFor="char-prompt">Системная инструкция и характер</label>
            <textarea
              id="char-prompt"
              rows={5}
              value={editing.systemPrompt}
              onChange={(event) => update("systemPrompt", event.target.value)}
              placeholder="Как персонаж общается, что важно учитывать."
            />
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="char-tts">TTS-провайдер</label>
              <select
                id="char-tts"
                value={editing.ttsProvider}
                onChange={(event) => update("ttsProvider", event.target.value)}
              >
                <option value="">Наследовать глобальный</option>
                <option value="system">Системный (Windows)</option>
                <option value="openai-compatible">OpenAI-совместимый API</option>
                <option value="fish-audio">Fish Audio</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="char-voice">Голос</label>
              {(editing.ttsProvider || config.voice.tts.provider) === "system" ? (
                <select
                  id="char-voice"
                  value={editing.ttsVoice}
                  onChange={(event) => update("ttsVoice", event.target.value)}
                >
                  <option value="">Наследовать / автоматически</option>
                  {voices.map((voice) => (
                    <option key={voice.name} value={voice.name}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="char-voice"
                  value={editing.ttsVoice}
                  onChange={(event) => update("ttsVoice", event.target.value)}
                  placeholder="Пусто — глобальный голос"
                  spellCheck={false}
                />
              )}
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="char-speed">Скорость: {editing.ttsSpeed.toFixed(2)}</label>
              <input
                id="char-speed"
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={editing.ttsSpeed}
                onChange={(event) => update("ttsSpeed", Number(event.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="char-volume">Громкость: {Math.round(editing.ttsVolume * 100)}%</label>
              <input
                id="char-volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={editing.ttsVolume}
                onChange={(event) => update("ttsVolume", Number(event.target.value))}
              />
            </div>
          </div>

          <div className="check-row">
            <label>
              <input
                type="checkbox"
                checked={editing.autoSpeak}
                onChange={(event) => update("autoSpeak", event.target.checked)}
              />
              Автоматически озвучивать ответы этого персонажа
            </label>
          </div>

          {feedback && (
            <div className={`feedback ${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>
              {feedback.kind === "success" ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
              <div><p>{feedback.text}</p></div>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || !editing.name.trim()}>
              <SaveIcon width={16} height={16} />
              {busy ? "Сохранение…" : "Сохранить"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void testVoice()}>
              <PlayIcon width={16} height={16} />
              Проверить голос
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
