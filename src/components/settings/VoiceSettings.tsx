import { useEffect, useRef, useState } from "react";
import type { AppConfig, SttConfig, TtsConfig } from "../../types";
import { nexusApi } from "../../services/nexus";
import { listSystemVoices, speakText, stopSpeaking } from "../../services/voice";
import { AlertIcon, CheckIcon, MicIcon, PlayIcon, SaveIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
  section?: "tts" | "stt" | "all";
}

type Feedback = { kind: "success" | "error"; text: string } | null;

export function VoiceSettings({ config, onConfigChange, section = "all" }: Props) {
  const [tts, setTts] = useState<TtsConfig>(config.voice.tts);
  const [stt, setStt] = useState<SttConfig>(config.voice.stt);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  const [testingTts, setTestingTts] = useState(false);
  const [testingMic, setTestingMic] = useState(false);
  const [level, setLevel] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [saving, setSaving] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setTts(config.voice.tts);
    setStt(config.voice.stt);
  }, [config.voice]);

  useEffect(() => {
    void listSystemVoices().then(setVoices);
    return () => stopMic();
  }, []);

  function stopMic() {
    if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    frameRef.current = null;
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (contextRef.current) {
      void contextRef.current.close();
      contextRef.current = null;
    }
    setTestingMic(false);
    setLevel(0);
  }

  async function loadMicrophones() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicrophones(devices.filter((device) => device.kind === "audioinput"));
    } catch {
      setMicrophones([]);
    }
  }

  async function testMicrophone() {
    stopMic();
    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: stt.microphoneId
          ? { deviceId: { exact: stt.microphoneId } }
          : true,
      });
      streamRef.current = stream;
      await loadMicrophones();
      const context = new AudioContext();
      contextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setTestingMic(true);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) {
          const normalized = (value - 128) / 128;
          sum += normalized * normalized;
        }
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        frameRef.current = requestAnimationFrame(tick);
      };
      tick();
      timerRef.current = window.setTimeout(stopMic, 5000);
    } catch (caught) {
      setFeedback({
        kind: "error",
        text:
          caught instanceof Error
            ? `Микрофон недоступен: ${caught.message}`
            : "Не удалось получить доступ к микрофону.",
      });
    }
  }

  async function testVoice() {
    setTestingTts(true);
    setFeedback(null);
    try {
      await speakText(
        "Привет! Это тестовый голос NEXUS. Слышно меня хорошо?",
        tts,
      );
      setFeedback({ kind: "success", text: "Тестовый голос воспроизведён." });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Не удалось озвучить текст.",
      });
    } finally {
      setTestingTts(false);
    }
  }

  async function save() {
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await nexusApi.saveConfig({
        ...config,
        voice: { tts, stt },
      });
      onConfigChange(saved);
      setFeedback({ kind: "success", text: "Голосовые настройки сохранены." });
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
      {section !== "stt" && (
      <div className="card">
        <div className="card-header">
          <div>
            <h2>TTS — озвучивание ответов</h2>
            <p className="muted">Windows, Fish Audio и OpenAI-совместимые TTS API.</p>
          </div>
          <span className={`badge ${tts.enabled ? "badge-success" : "badge-muted"}`}>
            {tts.enabled ? "включено" : "выключено"}
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="tts-provider">TTS-провайдер</label>
            <select
              id="tts-provider"
              value={tts.provider}
              onChange={(event) =>
                setTts({ ...tts, provider: event.target.value as TtsConfig["provider"] })
              }
            >
              <option value="system">Системный (Windows, офлайн)</option>
              <option value="openai-compatible">OpenAI-совместимый API</option>
              <option value="fish-audio">Fish Audio</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="tts-voice">Голос</label>
            {tts.provider === "system" ? (
              <select
                id="tts-voice"
                value={tts.voice}
                onChange={(event) => setTts({ ...tts, voice: event.target.value })}
              >
                <option value="">Автоматически по языку</option>
                {voices.map((voice) => (
                  <option key={voice.name} value={voice.name}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="tts-voice"
                value={tts.voice}
                onChange={(event) => setTts({ ...tts, voice: event.target.value })}
                placeholder={tts.provider === "fish-audio" ? "reference_id" : "alloy"}
                spellCheck={false}
              />
            )}
          </div>
        </div>

        {tts.provider !== "system" && (
          <>
            <div className="field">
              <label htmlFor="tts-url">API URL</label>
              <input
                id="tts-url"
                value={tts.baseUrl}
                onChange={(event) => setTts({ ...tts, baseUrl: event.target.value })}
                placeholder={tts.provider === "fish-audio" ? "https://api.fish.audio/v1" : "http://localhost:8880/v1"}
                spellCheck={false}
              />
              <span className="field-hint">
                {tts.provider === "fish-audio" ? "POST /tts, голос задаётся через reference_id." : "Подходит OpenAI TTS, LocalAI и серверы с /audio/speech."}
              </span>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="tts-key">API Key (если нужен)</label>
                <input
                  id="tts-key"
                  type="password"
                  value={tts.apiKey}
                  onChange={(event) => setTts({ ...tts, apiKey: event.target.value })}
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="tts-model">Модель</label>
                <input
                  id="tts-model"
                  value={tts.model}
                  onChange={(event) => setTts({ ...tts, model: event.target.value })}
                  placeholder="tts-1"
                  spellCheck={false}
                />
              </div>
            </div>
          </>
        )}

        {tts.provider === "fish-audio" && (
          <div className="form-row">
            <div className="field">
              <label htmlFor="tts-emotion">Эмоция / тег стиля</label>
              <select id="tts-emotion" value={tts.emotion} onChange={(event) => setTts({ ...tts, emotion: event.target.value })}>
                <option value="neutral">neutral</option>
                <option value="whisper">whisper</option>
                <option value="angry">angry</option>
                <option value="sad">sad</option>
                <option value="excited">excited</option>
                <option value="calm">calm</option>
              </select>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={tts.emotionTags} onChange={(event) => setTts({ ...tts, emotionTags: event.target.checked })} />
              Добавлять тег эмоции к тексту
            </label>
          </div>
        )}

        <div className="form-row">
          <div className="field">
            <label htmlFor="tts-speed">Скорость: {tts.speed.toFixed(2)}</label>
            <input
              id="tts-speed"
              type="range"
              min="0.5"
              max="2"
              step="0.05"
              value={tts.speed}
              onChange={(event) => setTts({ ...tts, speed: Number(event.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="tts-volume">Громкость: {Math.round(tts.volume * 100)}%</label>
            <input
              id="tts-volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={tts.volume}
              onChange={(event) => setTts({ ...tts, volume: Number(event.target.value) })}
            />
          </div>
        </div>

        <div className="check-row">
          <label>
            <input
              type="checkbox"
              checked={tts.enabled}
              onChange={(event) => setTts({ ...tts, enabled: event.target.checked })}
            />
            Озвучивание включено
          </label>
          <label>
            <input
              type="checkbox"
              checked={tts.autoSpeak}
              onChange={(event) => setTts({ ...tts, autoSpeak: event.target.checked })}
            />
            Автоматически озвучивать ответы
          </label>
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>
            {feedback.kind === "success" ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
            <div><p>{feedback.text}</p></div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <SaveIcon width={16} height={16} />
            {saving ? "Сохранение…" : "Сохранить TTS"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void testVoice()} disabled={testingTts}>
            <PlayIcon width={16} height={16} />
            {testingTts ? "Воспроизведение…" : "Прослушать тест"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={stopSpeaking}>
            Остановить звук
          </button>
        </div>
      </div>
      )}

      {section !== "tts" && (
      <div className="card">
        <div className="card-header">
          <div>
            <h2>STT — распознавание речи</h2>
            <p className="muted">Локальный Whisper или совместимый сервер распознавания.</p>
          </div>
          <span className={`badge ${stt.enabled ? "badge-success" : "badge-muted"}`}>
            {stt.enabled ? "включено" : "выключено"}
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="stt-provider">Движок распознавания</label>
            <select id="stt-provider" value={stt.provider} onChange={(event) => {
              const provider = event.target.value as SttConfig["provider"];
              const baseUrl = stt.baseUrl.trim();
              const knownDefaults = ["https://api.openai.com/v1", "http://127.0.0.1:8178/v1"];
              setStt({
                ...stt,
                provider,
                baseUrl: knownDefaults.includes(baseUrl)
                  ? provider === "whisper-local" ? "http://127.0.0.1:8178/v1" : "https://api.openai.com/v1"
                  : stt.baseUrl,
              });
            }}>
              <option value="whisper-local">Локальный whisper.cpp / faster-whisper server</option>
              <option value="openai-compatible">Облачный OpenAI-compatible</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="stt-url">{stt.provider === "whisper-local" ? "Локальный API URL" : "API URL"}</label>
            <input
              id="stt-url"
              value={stt.baseUrl}
              onChange={(event) => setStt({ ...stt, baseUrl: event.target.value })}
              placeholder={stt.provider === "whisper-local" ? "http://127.0.0.1:8178/v1" : "https://api.openai.com/v1"}
              spellCheck={false}
            />
            <span className="field-hint">
              {stt.provider === "whisper-local"
                ? "Укажите URL уже запущенного whisper.cpp / faster-whisper сервера. NEXUS не скачивает модель автоматически."
                : "Подходит OpenAI Whisper, whisper.cpp server, faster-whisper-server и LocalAI."}
            </span>
          </div>
          {stt.provider === "openai-compatible" && <div className="field">
            <label htmlFor="stt-key">API Key (если нужен)</label>
            <input
              id="stt-key"
              type="password"
              value={stt.apiKey}
              onChange={(event) => setStt({ ...stt, apiKey: event.target.value })}
              autoComplete="off"
            />
          </div>}
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="stt-model">Модель</label>
            <input
              id="stt-model"
              value={stt.model}
              onChange={(event) => setStt({ ...stt, model: event.target.value })}
              placeholder={stt.provider === "whisper-local" ? "small (recommended)" : "whisper-1"}
              spellCheck={false}
            />
          </div>
          <div className="field">
            <label htmlFor="stt-language">Язык</label>
            <input
              id="stt-language"
              value={stt.language}
              onChange={(event) => setStt({ ...stt, language: event.target.value })}
              placeholder="ru"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="stt-mic">Микрофон</label>
          <div className="input-with-action">
            <select
              id="stt-mic"
              value={stt.microphoneId}
              onChange={(event) => setStt({ ...stt, microphoneId: event.target.value })}
            >
              <option value="">Микрофон по умолчанию</option>
              {microphones.map((microphone, index) => (
                <option key={microphone.deviceId || index} value={microphone.deviceId}>
                  {microphone.label || `Микрофон ${index + 1}`}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadMicrophones()}>
              Обновить
            </button>
          </div>
        </div>

        <div className="card subtle">
          <div className="card-header"><div><h3>Wake word</h3><p className="muted">Энергоэкономичное ожидание ключевой фразы. Нужен установленный локальный движок.</p></div></div>
          <div className="form-row">
            <label className="check-row"><input type="checkbox" checked={stt.wakeWordEnabled} onChange={(event) => setStt({ ...stt, wakeWordEnabled: event.target.checked })} />Включить wake word</label>
            <div className="field"><label htmlFor="wake-word">Фраза</label><input id="wake-word" value={stt.wakeWord} onChange={(event) => setStt({ ...stt, wakeWord: event.target.value })} placeholder="nexus" /></div>
            <div className="field"><label htmlFor="wake-engine">Движок</label><select id="wake-engine" value={stt.wakeWordEngine} onChange={(event) => setStt({ ...stt, wakeWordEngine: event.target.value as SttConfig["wakeWordEngine"] })}><option value="off">Не установлен</option><option value="openwakeword">openWakeWord (CPU)</option><option value="porcupine">Porcupine</option></select></div>
          </div>
          {stt.wakeWordEnabled && stt.wakeWordEngine === "off" && <p className="field-hint">Функция не запускается: сначала установите локальный wake-word engine. CUDA не требуется.</p>}
        </div>

        <div className="mic-test">
          <button type="button" className="btn btn-secondary" onClick={() => void testMicrophone()} disabled={testingMic}>
            <MicIcon width={16} height={16} />
            {testingMic ? "Слушаю 5 секунд…" : "Проверить микрофон"}
          </button>
          <div className="mic-level" aria-label="Уровень микрофона">
            <span style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
          {testingMic && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={stopMic}>
              Стоп
            </button>
          )}
        </div>

        <div className="check-row">
          <label>
            <input
              type="checkbox"
              checked={stt.enabled}
              onChange={(event) => setStt({ ...stt, enabled: event.target.checked })}
            />
            Голосовой ввод в чате
          </label>
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>
            {feedback.kind === "success" ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
            <div><p>{feedback.text}</p></div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <SaveIcon width={17} height={17} />
            {saving ? "Сохранение…" : "Сохранить STT"}
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
