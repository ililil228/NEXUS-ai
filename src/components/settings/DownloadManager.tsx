import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { DownloadProgressEvent } from "../../types";
import { nexusApi } from "../../services/nexus";
import { DownloadIcon, ExternalIcon } from "../Icons";

interface DownloadItem {
  id: string;
  url: string;
  name: string;
  status: "waiting" | "downloading" | "done" | "error";
  received: number;
  total: number;
  percent: number;
  error: string;
  path: string;
}

function formatBytes(value: number): string {
  if (value <= 0) return "0 Б";
  const units = ["Б", "КБ", "МБ", "ГБ"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const size = value / 1024 ** index;
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function DownloadManager() {
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void listen<DownloadProgressEvent>("download-progress", (event) => {
      const payload = event.payload;
      setItems((all) =>
        all.map((item) =>
          item.id === payload.id
            ? {
                ...item,
                status: payload.percent >= 100 ? "done" : "downloading",
                received: payload.received,
                total: payload.total || item.total,
                percent: payload.percent,
              }
            : item,
        ),
      );
    }).then((unlisten) => {
      if (cancelled) unlisten();
      else dispose = unlisten;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  async function start() {
    setMessage("");
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
      if (!/^https?:$/.test(parsed.protocol)) throw new Error();
    } catch {
      setMessage("Нужна корректная HTTP(S)-ссылка.");
      return;
    }

    const id = `dl-${Date.now()}`;
    const name = fileName.trim() || parsed.pathname.split("/").filter(Boolean).pop() || "download.bin";
    const item: DownloadItem = {
      id,
      url: parsed.toString(),
      name,
      status: "waiting",
      received: 0,
      total: 0,
      percent: -1,
      error: "",
      path: "",
    };
    setItems((all) => [item, ...all]);
    setUrl("");
    setFileName("");

    try {
      const result = await nexusApi.downloadFile(id, item.url, name);
      setItems((all) =>
        all.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                status: "done",
                percent: 100,
                received: result.bytes,
                total: result.bytes,
                path: result.path,
              }
            : entry,
        ),
      );
    } catch (error) {
      const text = error instanceof Error ? error.message : "Загрузка не удалась.";
      setItems((all) =>
        all.map((entry) => (entry.id === id ? { ...entry, status: "error", error: text } : entry)),
      );
    }
  }

  async function reveal(path: string) {
    try {
      await nexusApi.revealDownload(path);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось открыть папку.");
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Менеджер загрузок</h2>
            <p className="muted">
              Файлы сохраняются в <code>Загрузки\NEXUS</code>. Процент и размер обновляются в реальном
              времени; при ошибке частичный файл удаляется.
            </p>
          </div>
          <DownloadIcon width={22} height={22} />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="download-url">URL файла или модели</label>
            <input
              id="download-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/model.gguf"
              spellCheck={false}
            />
            <span className="field-hint">Только HTTP/HTTPS. Папка назначения фиксирована.</span>
          </div>
          <div className="field">
            <label htmlFor="download-name">Имя файла</label>
            <input
              id="download-name"
              value={fileName}
              onChange={(event) => setFileName(event.target.value)}
              placeholder="необязательно"
            />
            <span className="field-hint">Если файл существует, NEXUS добавит номер.</span>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => void start()}>
            <DownloadIcon width={16} height={16} />
            Скачать
          </button>
        </div>

        {message && <p className="muted small">{message}</p>}

        <div className="download-list">
          {items.length === 0 ? (
            <p className="muted">Загрузок пока нет. Список живёт до перезапуска приложения.</p>
          ) : (
            items.map((item) => (
              <div className={`download-item status-${item.status}`} key={item.id}>
                <div className="download-main">
                  <strong>{item.name}</strong>
                  <span className="muted small">
                    {item.status === "error"
                      ? item.error
                      : item.status === "done"
                        ? `Готово · ${formatBytes(item.received)}`
                        : item.total > 0
                          ? `${formatBytes(item.received)} из ${formatBytes(item.total)} · ${item.percent}%`
                          : `${formatBytes(item.received)} · ожидание данных…`}
                  </span>
                  {item.status === "downloading" && (
                    <div className="download-progress">
                      <span style={{ width: `${Math.max(item.percent, 2)}%` }} />
                    </div>
                  )}
                </div>
                {item.status === "done" && item.path ? (
                  <button
                    type="button"
                    className="icon-btn"
                    title="Показать в Проводнике"
                    aria-label="Показать в Проводнике"
                    onClick={() => void reveal(item.path)}
                  >
                    <ExternalIcon width={16} height={16} />
                  </button>
                ) : (
                  <span className="badge badge-muted">{item.status === "error" ? "ошибка" : "загрузка"}</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
