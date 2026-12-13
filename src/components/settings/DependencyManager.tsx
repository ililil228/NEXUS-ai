import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { DependencyProgressEvent, DependencyStatus } from "../../types";
import { nexusApi } from "../../services/nexus";
import {
  CheckIcon,
  DownloadIcon,
  ExternalIcon,
  RefreshIcon,
  StopIcon,
  TrashIcon,
} from "../Icons";

function formatBytes(value: number): string {
  if (value <= 0) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const size = value / 1024 ** index;
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatSpeed(bytesPerSecond: number): string {
  return bytesPerSecond > 0 ? `${formatBytes(bytesPerSecond)}/с` : "—";
}

function formatEta(seconds: number): string {
  if (seconds <= 0) return "—";
  if (seconds < 60) return `${seconds} с`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes} мин ${rest} с`;
}

const CATEGORY_LABELS: Record<string, string> = {
  STT: "Распознавание речи",
  TTS: "Синтез речи",
  VAD: "Детектор речи",
};

const STATUS_LABELS: Record<DependencyStatus["status"], string> = {
  notInstalled: "не установлена",
  partial: "загрузка приостановлена",
  installed: "установлена",
  error: "ошибка",
};

export function DependencyManager() {
  const [items, setItems] = useState<DependencyStatus[]>([]);
  const [progress, setProgress] = useState<Record<string, DependencyProgressEvent>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [paused, setPaused] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function reload() {
    setLoading(true);
    try {
      setItems(await nexusApi.listDependencies());
      setMessage("");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось получить список моделей.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void listen<DependencyProgressEvent>("dependency-progress", (event) => {
      setProgress((all) => ({ ...all, [event.payload.id]: event.payload }));
    }).then((unlisten) => {
      if (cancelled) unlisten();
      else dispose = unlisten;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  async function install(item: DependencyStatus) {
    setBusy((all) => ({ ...all, [item.id]: true }));
    setPaused((all) => ({ ...all, [item.id]: false }));
    setMessage("");
    try {
      const updated = await nexusApi.downloadDependency(item.id);
      setItems((all) => all.map((entry) => (entry.id === item.id ? updated : entry)));
      setMessage(`«${item.title}» установлена.`);
      setProgress((all) => {
        const next = { ...all };
        delete next[item.id];
        return next;
      });
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "Не удалось скачать модель.";
      setMessage(text);
      void reload();
    } finally {
      setBusy((all) => ({ ...all, [item.id]: false }));
    }
  }

  async function pause(item: DependencyStatus) {
    try {
      await nexusApi.cancelDependency(item.id, false);
      setPaused((all) => ({ ...all, [item.id]: true }));
      setMessage(`«${item.title}» приостановлена. Можно продолжить позже.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось приостановить загрузку.");
    }
  }

  async function cancelDownload(item: DependencyStatus) {
    if (!window.confirm(`Отменить загрузку «${item.title}» и удалить неполный файл?`)) return;
    try {
      await nexusApi.cancelDependency(item.id, true);
      setProgress((all) => {
        const next = { ...all };
        delete next[item.id];
        return next;
      });
      await reload();
      setMessage(`Загрузка «${item.title}» отменена.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось отменить загрузку.");
    }
  }

  async function remove(item: DependencyStatus) {
    if (!window.confirm(`Удалить модель «${item.title}» с диска?`)) return;
    setBusy((all) => ({ ...all, [item.id]: true }));
    try {
      await nexusApi.removeDependency(item.id);
      await reload();
      setMessage(`«${item.title}» удалена.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось удалить модель.");
    } finally {
      setBusy((all) => ({ ...all, [item.id]: false }));
    }
  }

  const grouped = items.reduce<Record<string, DependencyStatus[]>>((acc, item) => {
    (acc[item.category] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Модели и зависимости</h2>
            <p className="muted">
              Локальные модели для распознавания речи, синтеза и детектора речи. Загрузка запускается
              только вручную, файлы хранятся на этом компьютере.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reload()} disabled={loading}>
            <RefreshIcon width={15} height={15} />
            Обновить
          </button>
        </div>

        {message && <p className="muted small">{message}</p>}
        {loading && <p className="muted">Проверяем установленные модели…</p>}

        {!loading && items.length === 0 && (
          <p className="muted">Каталог пуст: в этой сборке нет доступных моделей.</p>
        )}

        {Object.entries(grouped).map(([category, list]) => (
          <div className="dependency-group" key={category}>
            <h3 className="dependency-group-title">{CATEGORY_LABELS[category] ?? category}</h3>
            <div className="dependency-list">
              {list.map((item) => {
                const state = progress[item.id];
                const running = Boolean(busy[item.id]) && !paused[item.id];
                const percent = state?.percent ?? -1;
                const canResume = item.status === "partial" && !running;
                return (
                  <div className={`dependency-item${item.installed ? " installed" : ""}`} key={item.id}>
                    <div className="dependency-main">
                      <div className="dependency-head">
                        <strong>{item.title}</strong>
                        <span
                          className={`badge ${
                            item.installed
                              ? "badge-success"
                              : item.status === "error"
                                ? "badge-danger"
                                : "badge-muted"
                          }`}
                        >
                          {paused[item.id] ? "приостановлена" : STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <p className="muted small">{item.hint}</p>
                      <span className="muted small">
                        {item.installed
                          ? `${item.fileName} · ${formatBytes(item.installedBytes)}`
                          : item.status === "partial"
                            ? `${item.fileName} · загружено ${formatBytes(item.partialBytes)} из ~${formatBytes(item.approximateBytes)}`
                            : `${item.fileName} · ~${formatBytes(item.approximateBytes)}`}
                      </span>
                      {running && (
                        <div className="download-progress">
                          <span style={{ width: `${Math.max(percent, 2)}%` }} />
                        </div>
                      )}
                      {running && state && (
                        <span className="muted small">
                          {formatBytes(state.received)} из {formatBytes(state.total)} · {percent}% ·{" "}
                          {formatSpeed(state.speedBps)} · осталось {formatEta(state.etaSecs)}
                        </span>
                      )}
                      {item.status === "error" && item.lastError && (
                        <span className="muted small">{item.lastError}</span>
                      )}
                    </div>
                    <div className="dependency-actions">
                      {item.installed ? (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Показать в Проводнике"
                            aria-label="Показать в Проводнике"
                            onClick={() => void nexusApi.revealDependency(item.id).catch(() => undefined)}
                          >
                            <ExternalIcon width={16} height={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Удалить модель"
                            aria-label="Удалить модель"
                            disabled={running || Boolean(busy[item.id])}
                            onClick={() => void remove(item)}
                          >
                            <TrashIcon width={16} height={16} />
                          </button>
                        </>
                      ) : running ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void pause(item)}
                          >
                            <StopIcon width={15} height={15} />
                            Пауза
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Отменить и удалить неполный файл"
                            aria-label="Отменить загрузку"
                            onClick={() => void cancelDownload(item)}
                          >
                            <TrashIcon width={16} height={16} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void install(item)}
                          disabled={Boolean(busy[item.id])}
                        >
                          <DownloadIcon width={15} height={15} />
                          {canResume ? "Продолжить" : "Скачать"}
                        </button>
                      )}
                      {item.installed && !running && <CheckIcon width={16} height={16} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="inline-notice notice-block">
          <div>
            <strong>Куда сохраняются файлы</strong>
            <p>
              В каталог данных NEXUS: <code>%APPDATA%\com.nexus.desktop\models</code>. Незавершённые
              загрузки сохраняются как <code>.part</code> и продолжаются с того же места. Перед
              загрузкой проверяется свободное место на диске.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
