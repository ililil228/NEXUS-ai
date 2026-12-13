import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { AppConfig, AppSettings, ChatSession, StoredMessage } from "../types";
import { nexusApi } from "../services/nexus";
import { speakText, stopSpeaking } from "../services/voice";
import { setCompanionState } from "../services/companion";
import {
  AlertIcon,
  MicIcon,
  PlayIcon,
  PlusIcon,
  RefreshIcon,
  SendIcon,
  SparkIcon,
  StopIcon,
  TrashIcon,
} from "./Icons";

interface ChatViewProps {
  settings: AppSettings | null;
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
  onOpenSettings: (tab?: "ai") => void;
  hidden?: boolean;
}

interface ChatTurn extends StoredMessage {
  id: string;
}

const SUGGESTIONS = [
  "С чего начать развитие NEXUS?",
  "Помоги спроектировать модуль MCP",
  "Составь план первого релиза",
];

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

function toTurn(message: StoredMessage): ChatTurn {
  return { ...message, id: nextId(message.role) };
}

function isConfigured(settings: AppSettings | null): settings is AppSettings {
  if (!settings) return false;
  return Boolean(settings.baseUrl.trim() && settings.model.trim());
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Не удалось прочитать аудиозапись."));
    reader.readAsDataURL(blob);
  });
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function audioFilename(mime: string): string {
  const type = mime.split(";")[0]?.trim().toLowerCase();
  const extension = type === "audio/ogg" ? "ogg"
    : type === "audio/mp4" ? "m4a"
      : type === "audio/wav" ? "wav"
        : type === "audio/mpeg" ? "mp3"
          : "webm";
  return `speech.${extension}`;
}

export function ChatView({
  settings,
  config,
  onConfigChange,
  onOpenSettings,
  hidden = false,
}: ChatViewProps) {
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [retryHistory, setRetryHistory] = useState<ChatTurn[] | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const loadedRef = useRef<string | null>(null);
  const activeIdRef = useRef("");
  const streamIdRef = useRef("");
  const streamTurnIdRef = useRef("");
  const cancelledRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const activeCharacter =
    config.characters.find((character) => character.id === config.activeCharacterId) ??
    config.characters[0];
  const activeId = activeCharacter?.id ?? "";
  const configured = isConfigured(settings);
  const displayName = activeCharacter?.name || "NEXUS";
  const canRecord = config.voice.stt.enabled;
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null;
  const lastAssistantId = [...messages].reverse().find((message) => message.role === "assistant")?.id;

  async function openWorkMode() {
    try {
      await nexusApi.openAllowedTarget("opencode", "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось открыть OpenCode.");
    }
  }

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (hidden) return;
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending, error, hidden]);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void listen<{ streamId: string; delta: string }>("ai-stream-chunk", (event) => {
      if (event.payload.streamId !== streamIdRef.current) return;
      const turnId = streamTurnIdRef.current;
      if (!turnId) return;
      setMessages((current) =>
        current.map((message) =>
          message.id === turnId
            ? { ...message, content: message.content + event.payload.delta }
            : message,
        ),
      );
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 180)}px`;
  }, [input]);

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    stopActiveStream();
    setHistoryLoading(true);
    setMessages([]);
    setChats([]);
    setActiveChatId("");
    setRetryHistory(null);
    setError(null);
    setVoiceError(null);
    stopSpeaking();
    nexusApi
      .listChats(activeId)
      .then(async (list) => {
        if (!active) return;
        const remembered = window.localStorage.getItem(`nexus.chat.${activeId}`);
        let chosen = list.find((chat) => chat.id === remembered) ?? list[0];
        if (!chosen) {
          chosen = await nexusApi.createChat(activeId, "Основной чат");
          if (!active) return;
          list = [chosen];
        }
        setChats(list);
        setActiveChatId(chosen.id);
        setMessages(chosen.messages.map(toTurn));
        loadedRef.current = chosen.id;
        window.localStorage.setItem(`nexus.chat.${activeId}`, chosen.id);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof Error ? caught.message : "Не удалось загрузить историю диалога.",
        );
        loadedRef.current = null;
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeId]);

  useEffect(() => {
    if (!activeChatId || historyLoading || sending || loadedRef.current !== activeChatId) return;
    const payload = messages.map(({ role, content, createdAt }): StoredMessage => ({
      role,
      content,
      createdAt,
    }));
    const timer = window.setTimeout(() => {
      nexusApi
        .saveChatMessages(activeChatId, payload)
        .then(() => {
          setChats((all) =>
            all.map((chat) =>
              chat.id === activeChatId
                ? { ...chat, messages: payload, updatedAt: Date.now() }
                : chat,
            ),
          );
        })
        .catch((caught) => {
          setError(
            caught instanceof Error ? caught.message : "Не удалось сохранить историю диалога.",
          );
        });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [messages, historyLoading, activeChatId, sending]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recordTimerRef.current != null) window.clearTimeout(recordTimerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
    };
  }, []);

  async function runAssistant(history: ChatTurn[]) {
    const characterId = activeId;
    const streamId = nextId("stream");
    const assistantId = nextId("assistant");
    streamIdRef.current = streamId;
    streamTurnIdRef.current = assistantId;
    cancelledRef.current = false;
    setSending(true);
    setCompanionState("thinking");
    setError(null);
    setRetryHistory(null);
    setMessages([
      ...history,
      { id: assistantId, role: "assistant", content: "", createdAt: Date.now() },
    ]);
    try {
      const reply = await nexusApi.streamMessage(
        history.map(({ role, content }) => ({ role, content })),
        characterId,
        streamId,
      );
      if (activeIdRef.current !== characterId) return;
      const text = reply.content;
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId ? { ...message, content: text || message.content } : message,
        ),
      );
      const shouldSpeak =
        config.voice.tts.enabled &&
        (activeCharacter?.autoSpeak || config.voice.tts.autoSpeak);
      if (shouldSpeak && text.trim()) {
        void speakMessage({ id: assistantId, role: "assistant", content: text, createdAt: Date.now() });
      }
    } catch (caught) {
      if (activeIdRef.current !== characterId) return;
      const message =
        typeof caught === "string"
          ? caught
          : caught instanceof Error
            ? caught.message
            : "Не удалось получить ответ от провайдера.";
      if (cancelledRef.current || message === "Генерация отменена.") {
        setMessages((current) =>
          current.filter((item) => !(item.id === assistantId && !item.content.trim())),
        );
      } else {
        setError(message);
        setRetryHistory(history);
      }
    } finally {
      if (streamIdRef.current === streamId) {
        streamIdRef.current = "";
        streamTurnIdRef.current = "";
      }
      setSending(false);
      setCompanionState("idle");
    }
  }

  async function handleCancel() {
    const streamId = streamIdRef.current;
    if (!streamId) return;
    cancelledRef.current = true;
    try {
      await nexusApi.cancelStream(streamId);
    } catch {
      // Cancellation is best-effort; the stream command still returns and cleans up.
    }
  }

  function stopActiveStream() {
    const streamId = streamIdRef.current;
    if (!streamId) return;
    cancelledRef.current = true;
    streamIdRef.current = "";
    streamTurnIdRef.current = "";
    void nexusApi.cancelStream(streamId).catch(() => undefined);
  }

  async function handleRegenerate() {
    if (sending) return;
    const lastUser = [...messages].reverse().find((message) => message.role === "user");
    if (!lastUser) return;
    const index = messages.lastIndexOf(lastUser);
    const history = messages.slice(0, index + 1);
    await runAssistant(history);
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;
    if (!configured) {
      setError(
        "Сначала настройте AI-провайдера: укажите Base URL и модель. Для облачных API также нужен ключ.",
      );
      return;
    }

    const userTurn: ChatTurn = {
      id: nextId("user"),
      role: "user",
      content: text,
      createdAt: Date.now(),
    };
    const history = [...messages, userTurn];
    if (activeChatId && messages.length === 0) {
      const title = text.slice(0, 40);
      void nexusApi
        .renameChat(activeChatId, title)
        .then(() => setChats((all) => all.map((chat) => (chat.id === activeChatId ? { ...chat, title } : chat))))
        .catch(() => undefined);
    }
    loadedRef.current = activeChatId;
    setMessages(history);
    setInput("");
    setError(null);
    await runAssistant(history);
  }

  async function handleRetry() {
    if (!retryHistory || sending) return;
    await runAssistant(retryHistory);
  }

  async function handleSwitchCharacter(id: string) {
    if (!id || id === activeId) return;
    try {
      const updated = await nexusApi.setActiveCharacter(id);
      onConfigChange(updated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось сменить персонажа.");
    }
  }

  function openChat(chat: ChatSession) {
    stopActiveStream();
    setActiveChatId(chat.id);
    setMessages(chat.messages.map(toTurn));
    loadedRef.current = chat.id;
    setRetryHistory(null);
    setError(null);
    setVoiceError(null);
    stopSpeaking();
    window.localStorage.setItem(`nexus.chat.${activeId}`, chat.id);
  }

  async function handleNewChat() {
    if (!activeId) return;
    try {
      const chat = await nexusApi.createChat(activeId, "Новый чат");
      setChats((all) => [chat, ...all]);
      openChat(chat);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось создать чат.");
    }
  }

  async function handleDeleteChat() {
    if (!activeChatId) return;
    const current = chats.find((chat) => chat.id === activeChatId);
    if (!window.confirm(`Удалить чат «${current?.title ?? "без названия"}»?`)) return;
    try {
      await nexusApi.deleteChat(activeChatId);
      const rest = chats.filter((chat) => chat.id !== activeChatId);
      if (rest.length > 0) {
        setChats(rest);
        openChat(rest[0]);
      } else {
        setChats([]);
        await handleNewChat();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось удалить чат.");
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  }

  function useSuggestion(text: string) {
    setInput(text);
    textareaRef.current?.focus();
  }

  async function speakMessage(message: ChatTurn) {
    setVoiceError(null);
    if (speakingId === message.id) {
      stopSpeaking();
      setSpeakingId(null);
      setCompanionState("idle");
      return;
    }
    setSpeakingId(message.id);
    setCompanionState("speaking");
    try {      await speakText(message.content, config.voice.tts, activeCharacter);
    } catch (caught) {
      setVoiceError(caught instanceof Error ? caught.message : "Не удалось озвучить ответ.");
    } finally {
      setSpeakingId((current) => (current === message.id ? null : current));
      setCompanionState("idle");
    }
  }

  function cleanupRecorder() {
    if (recordTimerRef.current != null) {
      window.clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
    setCompanionState("idle");
  }

  async function finishRecording() {
    const chunks = chunksRef.current;
    chunksRef.current = [];
    const mime = recorderRef.current?.mimeType || "audio/webm";
    cleanupRecorder();
    if (chunks.length === 0) {
      setVoiceError("Запись пустая. Попробуйте ещё раз.");
      return;
    }
    const blob = new Blob(chunks, { type: mime });
    if (blob.size < 800) {
      setVoiceError("Слишком короткая запись. Удерживайте кнопку чуть дольше.");
      return;
    }
    setTranscribing(true);
    setCompanionState("thinking");
    setVoiceError(null);
    try {
      const dataUrl = await blobToBase64(blob);
      const text = await nexusApi.sttTranscribe(config.voice.stt, dataUrl, audioFilename(mime));
      setInput((current) => (current.trim() ? `${current.trim()} ${text}` : text));
      textareaRef.current?.focus();
    } catch (caught) {
      setVoiceError(
        caught instanceof Error ? caught.message : "Не удалось распознать речь.",
      );
    } finally {
      setTranscribing(false);
      setCompanionState("idle");
    }
  }

  async function startRecording() {
    if (!config.voice.stt.enabled) {
      setVoiceError("Голосовой ввод выключен. Включите STT в настройках.");
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError("Запись с микрофона не поддерживается этим WebView.");
      return;
    }
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: config.voice.stt.microphoneId
          ? { deviceId: { exact: config.voice.stt.microphoneId } }
          : true,
      });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        void finishRecording();
      };
      recorder.start();
      setRecording(true);
      setCompanionState("listening");
      recordTimerRef.current = window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 60_000);
    } catch (caught) {
      cleanupRecorder();
      setVoiceError(
        caught instanceof Error
          ? `Микрофон недоступен: ${caught.message}`
          : "Не удалось получить доступ к микрофону.",
      );
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupRecorder();
    }
  }

  return (
    <section className="view chat-view" hidden={hidden}>
      <header className="view-header">
        <div>
          <h1>{displayName}</h1>
          <p className="muted">
            {configured
              ? `Провайдер: ${settings.provider} · модель: ${activeCharacter?.model || settings.model}`
              : "AI-провайдер ещё не настроен"}
          </p>
        </div>
        <div className="header-actions">
          {config.characters.length > 1 && (
            <select
              className="character-select"
              value={activeId}
              onChange={(event) => void handleSwitchCharacter(event.target.value)}
              aria-label="Выбрать персонажа"
            >
              {config.characters.map((character) => (
                <option key={character.id} value={character.id}>
                  {character.name}
                </option>
              ))}
            </select>
          )}
          {chats.length > 0 && (
            <div className="chat-switcher">
              <select
                className="character-select"
                value={activeChatId}
                onChange={(event) => {
                  const chat = chats.find((item) => item.id === event.target.value);
                  if (chat) openChat(chat);
                }}
                aria-label="Выбрать чат"
                title="Переключить чат"
              >
                {chats.map((chat) => (
                  <option key={chat.id} value={chat.id}>
                    {chat.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="icon-btn"
                onClick={() => void handleNewChat()}
                title="Новый чат"
                aria-label="Новый чат"
              >
                <PlusIcon width={17} height={17} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => void handleDeleteChat()}
                title="Удалить чат"
                aria-label="Удалить чат"
                disabled={chats.length <= 1}
              >
                <TrashIcon width={17} height={17} />
              </button>
            </div>
          )}
          {configured ? (
            <span className="badge badge-success">
              <span className="badge-dot" />
              {activeCharacter?.model || settings.model}
            </span>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenSettings("ai")}>
              Настроить AI
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void openWorkMode()}>
            Работа · OpenCode
          </button>
        </div>
      </header>

      <div className="chat-scroll" ref={listRef}>
        {historyLoading ? (
          <div className="welcome">
            <div className="welcome-icon">
              <SparkIcon width={28} height={28} />
            </div>
            <h2>Загрузка истории</h2>
            <p className="muted">Читаем локальную историю диалога…</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="welcome">
            <div className="welcome-icon">
              <SparkIcon width={28} height={28} />
            </div>
            <h2>Добро пожаловать в NEXUS</h2>
            <p className="muted">
              Чат «{activeChat?.title ?? "Основной"}» с персонажем «{displayName}». Сообщения
              отправляются напрямую в выбранный OpenAI-совместимый провайдер — без промежуточных
              серверов.
            </p>
            {!configured && (
              <div className="inline-notice">
                <AlertIcon width={18} height={18} />
                <span>
                  Укажите Base URL и модель. Облачным API нужен ключ, локальные провайдеры
                  (Ollama, LM Studio) работают без него.
                </span>
                <button type="button" className="link-btn" onClick={() => onOpenSettings("ai")}>
                  Открыть настройки
                </button>
              </div>
            )}
            <div className="suggestions">
              {SUGGESTIONS.map((text) => (
                <button
                  key={text}
                  type="button"
                  className="suggestion"
                  onClick={() => useSuggestion(text)}
                >
                  <SparkIcon width={16} height={16} />
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="messages">
            {messages.map((message) => (
              <article key={message.id} className={`message ${message.role}`}>
                <div className="message-avatar" aria-hidden="true">
                  {message.role === "user" ? "Вы" : displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="message-body">
                  <div className="message-role">
                    {message.role === "user" ? "Вы" : displayName}
                    {message.role === "assistant" && config.voice.tts.enabled && (
                      <button
                        type="button"
                        className="message-speak"
                        onClick={() => void speakMessage(message)}
                        title={speakingId === message.id ? "Остановить озвучивание" : "Озвучить"}
                        aria-label={speakingId === message.id ? "Остановить озвучивание" : "Озвучить"}
                      >
                        {speakingId === message.id ? (
                          <StopIcon width={13} height={13} />
                        ) : (
                          <PlayIcon width={13} height={13} />
                        )}
                      </button>
                    )}
                    {message.role === "assistant" &&
                      message.id === lastAssistantId &&
                      !sending && (
                        <button
                          type="button"
                          className="message-speak"
                          onClick={() => void handleRegenerate()}
                          title="Сгенерировать ответ заново"
                          aria-label="Сгенерировать ответ заново"
                        >
                          <RefreshIcon width={13} height={13} />
                        </button>
                      )}
                  </div>
                  <div className="message-content">{message.content}</div>
                  {message.role === "assistant" &&
                    !message.content &&
                    sending &&
                    message.id === streamTurnIdRef.current && (
                      <div className="typing" aria-label="Ожидание ответа">
                        <span />
                        <span />
                        <span />
                      </div>
                    )}
                </div>
              </article>
            ))}
          </div>
        )}

        {error && (
          <div className="error-banner" role="alert">
            <AlertIcon width={18} height={18} />
            <div>
              <strong>Ошибка</strong>
              <p>{error}</p>
            </div>
            <div className="error-actions">
              {retryHistory && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handleRetry()}
                  disabled={sending}
                >
                  <RefreshIcon width={16} height={16} />
                  Повторить
                </button>
              )}
              {!configured && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenSettings("ai")}>
                  Настройки
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="composer-wrap">
        {voiceError && (
          <div className="inline-notice composer-notice" role="alert">
            <AlertIcon width={16} height={16} />
            <span>{voiceError}</span>
            <button type="button" className="link-btn" onClick={() => setVoiceError(null)}>
              Скрыть
            </button>
          </div>
        )}
        <div className={`composer${recording ? " recording" : ""}`}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              configured
                ? "Напишите сообщение…  Enter — отправить, Shift+Enter — новая строка"
                : "Сначала настройте AI-провайдера в разделе «Настройки»"
            }
            rows={1}
            disabled={sending || !configured || transcribing}
            aria-label="Сообщение"
          />
          {canRecord && (
            <button
              type="button"
              className={`mic-btn${recording ? " recording" : ""}`}
              onClick={() => (recording ? stopRecording() : void startRecording())}
              disabled={sending || transcribing || !configured}
              title={recording ? "Остановить запись" : "Голосовой ввод"}
              aria-label={recording ? "Остановить запись" : "Голосовой ввод"}
            >
              {transcribing ? (
                <span className="mini-spinner" />
              ) : recording ? (
                <StopIcon width={18} height={18} />
              ) : (
                <MicIcon width={18} height={18} />
              )}
            </button>
          )}
          {sending ? (
            <button
              type="button"
              className="send-btn"
              onClick={() => void handleCancel()}
              title="Остановить генерацию"
              aria-label="Остановить генерацию"
            >
              <StopIcon width={18} height={18} />
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={() => void handleSend()}
              disabled={!input.trim() || !configured || transcribing}
              title={configured ? "Отправить сообщение" : "Требуется настроить AI-провайдера"}
              aria-label="Отправить сообщение"
            >
              <SendIcon width={18} height={18} />
            </button>
          )}
        </div>
        <p className="composer-hint">
          {sending
            ? "Генерация ответа… Нажмите квадрат, чтобы остановить."
            : recording
            ? "Идёт запись. Нажмите квадрат, чтобы остановить и распознать речь."
            : transcribing
              ? "Распознавание речи…"
              : configured
                ? "Ответы генерирует внешний AI-провайдер. Проверяйте важную информацию."
                : "Ввод заблокирован: проверьте Base URL и модель, для облачных API — ключ."}
        </p>
      </div>
    </section>
  );
}
