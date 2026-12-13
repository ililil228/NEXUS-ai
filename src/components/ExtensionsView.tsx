import { useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { ExtensionDependency, ExtensionInfo } from "../types";
import { nexusApi } from "../services/nexus";
import { AlertIcon, DownloadIcon, ExtensionsIcon, RefreshIcon, TrashIcon } from "./Icons";

const PACK_TYPE_LABELS: Record<string, string> = {
  integration: "Интеграция",
  mcp: "MCP",
  tool: "Инструменты",
  automation: "Автоматизация",
  knowledge: "Знания",
  personality: "Персонаж",
  ui: "Интерфейс",
  theme: "Тема",
  asset: "Ресурсы",
};

function packTypeLabel(kind: string): string {
  return PACK_TYPE_LABELS[kind] ?? kind;
}

function dependencyLabel(dependency: ExtensionDependency): string {
  if (typeof dependency === "string") return dependency;
  return dependency.version ? `${dependency.id} ≥ ${dependency.version}` : dependency.id;
}

export function ExtensionsView() {
  const [items, setItems] = useState<ExtensionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function reload() {
    setLoading(true);
    try {
      setItems(await nexusApi.listExtensions());
      setMessage("");
      // Core видит только реально включённые паки и MCP-серверы.
      void nexusApi.coreRefreshCapabilities().catch(() => undefined);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось получить список расширений.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "enter") {
          setDragOver(true);
        } else if (event.payload.type === "leave") {
          setDragOver(false);
        } else if (event.payload.type === "drop") {
          setDragOver(false);
          const npack = event.payload.paths.find((path) =>
            path.toLowerCase().endsWith(".npack"),
          );
          if (!npack) {
            setMessage("Перетащите файл с расширением .npack.");
            return;
          }
          void importPath(npack);
        }
      })
      .then((unlisten) => {
        if (cancelled) unlisten();
        else dispose = unlisten;
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function describeResult(result: { action: string; info: ExtensionInfo }): string {
    const name = result.info.manifest?.name ?? result.info.id;
    const version = result.info.manifest?.version ?? "";
    return result.action === "updated"
      ? `«${name}» обновлено до версии ${version}. Предыдущая версия сохранена для отката.`
      : `«${name}» ${version} установлено.`;
  }

  async function importPath(path: string) {
    setImporting(true);
    setMessage("");
    try {
      const result = await nexusApi.importNpack(path);
      await reload();
      setMessage(describeResult(result));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось установить пак.");
    } finally {
      setImporting(false);
    }
  }

  async function importFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".npack")) {
      setMessage("Выберите файл с расширением .npack.");
      return;
    }
    setImporting(true);
    setMessage("");
    try {
      const buffer = await file.arrayBuffer();
      const data = Array.from(new Uint8Array(buffer));
      const result = await nexusApi.importNpackData(file.name, data);
      await reload();
      setMessage(describeResult(result));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось установить пак.");
    } finally {
      setImporting(false);
    }
  }

  async function toggle(item: ExtensionInfo) {
    const enablesMcp =
      !item.enabled &&
      (item.manifest?.integrations ?? []).some((integration) => integration.type === "mcp");
    if (
      enablesMcp &&
      !window.confirm(
        `Пак «${item.manifest?.name ?? item.id}» подключит внешние MCP-серверы. ` +
          "Они будут запускаться от вашего имени. Продолжить?",
      )
    ) {
      return;
    }
    setBusy(item.id);
    setMessage("");
    try {
      const updated = await nexusApi.setExtensionEnabled(item.id, !item.enabled, enablesMcp);
      setItems((all) => all.map((entry) => (entry.id === item.id ? updated : entry)));
      setMessage(
        updated.enabled
          ? `Расширение «${updated.manifest?.name ?? updated.id}» включено.`
          : `Расширение «${updated.manifest?.name ?? updated.id}» отключено.`,
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось изменить состояние расширения.");
      await reload();
    } finally {
      setBusy(null);
    }
  }

  async function uninstall(item: ExtensionInfo) {
    if (
      !window.confirm(
        `Удалить расширение «${item.manifest?.name ?? item.id}»? Подключённые им MCP-серверы будут отключены.`,
      )
    ) {
      return;
    }
    setBusy(item.id);
    setMessage("");
    try {
      await nexusApi.uninstallExtension(item.id);
      await reload();
      setMessage(`Расширение «${item.manifest?.name ?? item.id}» удалено.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Не удалось удалить расширение.");
    } finally {
      setBusy(null);
    }
  }

  async function rollback(item: ExtensionInfo) {
    if (!window.confirm("Вернуть предыдущую версию расширения?")) return;
    setBusy(item.id);
    setMessage("");
    try {
      const updated = await nexusApi.rollbackExtension(item.id);
      await reload();
      setMessage(`«${updated.manifest?.name ?? updated.id}» откатано к версии ${updated.installedVersion}.`);
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "Не удалось выполнить откат.";
      setMessage(text);
      await reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="settings-pane">
      <input
        ref={fileRef}
        type="file"
        accept=".npack,application/zip"
        className="hidden-file-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Расширения NEXUS</h2>
            <p className="muted">
              Дополнения в формате <code>.npack</code>: интеграции, MCP-серверы, инструменты,
              автоматизации и другие возможности. Код паков при установке не исполняется.
            </p>
          </div>
          <div className="extensions-toolbar">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => fileRef.current?.click()}
              disabled={importing}
            >
              <DownloadIcon width={15} height={15} />
              {importing ? "Установка…" : "Импорт .npack"}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void reload()} disabled={loading}>
              <RefreshIcon width={15} height={15} />
              Обновить
            </button>
          </div>
        </div>

        <div className={`npack-dropzone${dragOver ? " active" : ""}`}>
          Перетащите файл <code>.npack</code> в окно NEXUS — архив будет проверен и установлен.
        </div>

        {message && <p className="muted small">{message}</p>}
        {loading && <p className="muted">Читаем установленные расширения…</p>}

        {!loading && items.length === 0 && (
          <div className="extensions-empty">
            <ExtensionsIcon width={28} height={28} />
            <div>
              <strong>Расширения не установлены</strong>
              <p className="muted small">
                Импортируйте <code>.npack</code> или поместите папку с <code>manifest.json</code> в
                каталог расширений. NEXUS продолжит работать без паков.
              </p>
            </div>
          </div>
        )}

        <div className="extensions-list">
          {items.map((item) => {
            const manifest = item.manifest;
            const dependencies = manifest?.dependencies ?? [];
            const integrations = manifest?.integrations ?? [];
            const mcpIntegrations = integrations.filter((integration) => integration.type === "mcp");
            return (
              <div className={`extension-item${item.enabled ? " enabled" : ""}`} key={`${item.id}-${item.path}`}>
                <div className="extension-main">
                  <div className="extension-head">
                    <strong>{manifest?.name ?? item.id}</strong>
                    {manifest && (
                      <span className="badge badge-muted">{packTypeLabel(manifest.packType)}</span>
                    )}
                    <span className={`badge ${item.enabled ? "badge-success" : "badge-muted"}`}>
                      {item.enabled ? "включено" : "выключено"}
                    </span>
                    {!item.compatible && <span className="badge badge-danger">несовместимо</span>}
                  </div>
                  <span className="muted small">
                    <code>{item.id}</code>
                    {manifest ? ` · v${manifest.version} · API ${manifest.coreApi}` : ""}
                    {manifest?.author ? ` · ${manifest.author}` : ""}
                    {item.previousVersion ? ` · откат доступен: v${item.previousVersion}` : ""}
                  </span>
                  {manifest?.description && <p className="muted small">{manifest.description}</p>}
                  {manifest && (
                    <span className="muted small">
                      Разрешения:{" "}
                      {manifest.permissions.length
                        ? manifest.permissions.join(", ")
                        : "без специальных разрешений"}
                    </span>
                  )}
                  {dependencies.length > 0 && (
                    <span className="muted small">
                      Зависимости: {dependencies.map(dependencyLabel).join(", ")}
                    </span>
                  )}
                  {integrations.length > 0 && (
                    <span className="muted small">
                      Интеграции:{" "}
                      {integrations
                        .map((integration) => `${integration.name || integration.id} (${integration.type})`)
                        .join(", ")}
                    </span>
                  )}
                  {item.mcpServers.length > 0 && (
                    <span className="muted small">
                      Подключено MCP-серверов: {item.mcpServers.length}
                      {mcpIntegrations.length > 0 ? " · работают через встроенный MCP Runtime" : ""}
                    </span>
                  )}
                  {item.error && (
                    <p className="muted small extension-error">
                      <AlertIcon width={14} height={14} /> {item.error}
                    </p>
                  )}
                </div>
                <div className="extension-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${item.enabled ? "btn-secondary" : "btn-primary"}`}
                    disabled={!item.compatible || busy === item.id}
                    onClick={() => void toggle(item)}
                  >
                    {busy === item.id ? "…" : item.enabled ? "Отключить" : "Включить"}
                  </button>
                  {item.previousVersion && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy === item.id}
                      onClick={() => void rollback(item)}
                    >
                      Откатить
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title="Удалить расширение"
                    aria-label="Удалить расширение"
                    disabled={busy === item.id}
                    onClick={() => void uninstall(item)}
                  >
                    <TrashIcon width={16} height={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="inline-notice notice-block">
          <div>
            <strong>Безопасность</strong>
            <p>
              Архив проверяется на Zip Slip, path traversal, архивные бомбы и повреждённые файлы.
              Неизвестные разрешения и типы паков отклоняются, код пака не исполняется. Включение
              внешних MCP-серверов требует подтверждения.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
