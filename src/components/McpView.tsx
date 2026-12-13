import { useEffect, useState } from "react";
import type {
  AddMcpServerInput,
  McpEnvVar,
  McpServer,
  McpStatus,
  McpTool,
  McpToolResult,
  McpTransport,
} from "../types";
import { nexusApi } from "../services/nexus";
import { AlertIcon, CheckIcon, PencilIcon, PlusIcon, PlugIcon, TrashIcon } from "./Icons";

const TRANSPORTS: Array<{ id: McpTransport; label: string; hint: string }> = [
  { id: "stdio", label: "stdio", hint: "Локальный процесс: команда и аргументы" },
  { id: "http", label: "HTTP", hint: "Удалённый MCP-сервер" },
  { id: "sse", label: "SSE", hint: "Сервер с Server-Sent Events" },
];

const emptyForm: AddMcpServerInput = {
  name: "",
  transport: "stdio",
  command: "",
  args: [],
  url: "",
  env: [],
};

function isSensitive(key: string): boolean {
  const upper = key.toUpperCase();
  return ["TOKEN", "KEY", "SECRET", "PASSWORD", "AUTH"].some((part) => upper.includes(part));
}

interface CallState {
  serverId: string;
  tool: McpTool;
}

interface CallOutput {
  name: string;
  result?: McpToolResult;
  error?: string;
}

export function McpView({ embedded = false }: { embedded?: boolean }) {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<AddMcpServerInput>(emptyForm);
  const [argsText, setArgsText] = useState("");
  const [envRows, setEnvRows] = useState<McpEnvVar[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, McpStatus>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [call, setCall] = useState<CallState | null>(null);
  const [callArgs, setCallArgs] = useState("{}");
  const [callOutput, setCallOutput] = useState<CallOutput | null>(null);
  const [calling, setCalling] = useState(false);

  useEffect(() => {
    let active = true;
    nexusApi
      .listMcpServers()
      .then(async (list) => {
        if (!active) return;
        setServers(list);
        const results = await Promise.allSettled(
          list.map((server) => nexusApi.mcpStatus(server.id)),
        );
        if (!active) return;
        const next: Record<string, McpStatus> = {};
        results.forEach((result, index) => {
          if (result.status === "fulfilled" && result.value) {
            next[list[index].id] = result.value;
          }
        });
        setStatuses(next);
      })
      .catch((caught) => {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Не удалось загрузить серверы.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function resetForm() {
    setForm(emptyForm);
    setArgsText("");
    setEnvRows([]);
    setEditingId(null);
  }

  function updateForm(patch: Partial<AddMcpServerInput>) {
    setForm((current) => ({ ...current, ...patch }));
    setError(null);
  }

  function updateEnv(index: number, patch: Partial<McpEnvVar>) {
    setEnvRows((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
    setError(null);
  }

  function startEdit(server: McpServer) {
    setEditingId(server.id);
    setForm({
      id: server.id,
      name: server.name,
      transport: server.transport,
      command: server.command ?? "",
      args: server.args,
      url: server.url ?? "",
      env: server.env,
    });
    setArgsText(server.args.join("\n"));
    setEnvRows(server.env);
    setError(null);
    setCall(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError("Укажите имя сервера.");
      return;
    }
    if (form.transport === "stdio" && !form.command?.trim()) {
      setError("Для stdio укажите команду запуска.");
      return;
    }
    if (form.transport !== "stdio") {
      const url = form.url?.trim() ?? "";
      if (!/^https?:\/\//i.test(url)) {
        setError("Для HTTP/SSE укажите корректный URL (http:// или https://).");
        return;
      }
    }

    setAdding(true);
    setError(null);
    try {
      const input: AddMcpServerInput = {
        id: editingId ?? undefined,
        name,
        transport: form.transport,
        command: form.transport === "stdio" ? form.command?.trim() : undefined,
        args:
          form.transport === "stdio"
            ? argsText
                .split(/\r?\n/)
                .map((arg) => arg.trim())
                .filter(Boolean)
            : [],
        url: form.transport === "stdio" ? undefined : form.url?.trim(),
        env: envRows.filter((item) => item.key.trim() || item.value.trim()),
      };
      if (editingId) {
        const updated = await nexusApi.updateMcpServer(input);
        setServers((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        await nexusApi.mcpDisconnect(updated.id);
        setStatuses((current) => {
          const next = { ...current };
          delete next[updated.id];
          return next;
        });
        setErrors((current) => ({ ...current, [updated.id]: "Конфигурация изменена, подключитесь заново." }));
      } else {
        const created = await nexusApi.addMcpServer(input);
        setServers((current) => [...current, created]);
      }
      resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось сохранить сервер.");
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(server: McpServer) {
    setBusyId(server.id);
    setError(null);
    try {
      if (server.enabled) {
        await nexusApi.mcpDisconnect(server.id);
        setStatuses((current) => {
          const next = { ...current };
          delete next[server.id];
          return next;
        });
      }
      const updated = await nexusApi.setMcpServerEnabled(server.id, !server.enabled);
      setServers((current) => current.map((item) => (item.id === server.id ? updated : item)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось изменить сервер.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(server: McpServer) {
    if (
      !window.confirm(
        `Удалить сервер «${server.name}» из списка? Это не влияет на другие приложения.`,
      )
    ) {
      return;
    }
    setBusyId(server.id);
    setError(null);
    try {
      await nexusApi.mcpDisconnect(server.id);
      await nexusApi.removeMcpServer(server.id);
      setServers((current) => current.filter((item) => item.id !== server.id));
      setStatuses((current) => {
        const next = { ...current };
        delete next[server.id];
        return next;
      });
      if (editingId === server.id) resetForm();
      if (call?.serverId === server.id) setCall(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось удалить сервер.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleConnect(server: McpServer) {
    setBusyId(server.id);
    setError(null);
    setErrors((current) => {
      const next = { ...current };
      delete next[server.id];
      return next;
    });
    try {
      const status = await nexusApi.mcpConnect(server.id);
      setStatuses((current) => ({ ...current, [server.id]: status }));
    } catch (caught) {
      setErrors((current) => ({
        ...current,
        [server.id]: caught instanceof Error ? caught.message : "Не удалось подключиться.",
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDisconnect(server: McpServer) {
    setBusyId(server.id);
    setError(null);
    try {
      const status = await nexusApi.mcpDisconnect(server.id);
      setStatuses((current) => {
        const next = { ...current };
        if (status.connected) next[server.id] = status;
        else delete next[server.id];
        return next;
      });
      if (call?.serverId === server.id) setCall(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось отключиться.");
    } finally {
      setBusyId(null);
    }
  }

  function startCall(serverId: string, tool: McpTool) {
    setCall({ serverId, tool });
    const schema = tool.inputSchema as { properties?: Record<string, unknown> } | null;
    const properties = schema && typeof schema === "object" ? schema.properties : undefined;
    const template = properties
      ? Object.fromEntries(Object.keys(properties).map((key) => [key, ""]))
      : {};
    setCallArgs(JSON.stringify(template, null, 2));
    setCallOutput(null);
  }

  async function runCall() {
    if (!call) return;
    let args: Record<string, unknown>;
    try {
      const parsed = JSON.parse(callArgs || "{}") as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Аргументы должны быть JSON-объектом.");
      }
      args = parsed as Record<string, unknown>;
    } catch (caught) {
      setCallOutput({
        name: call.tool.name,
        error: caught instanceof Error ? caught.message : "Некорректный JSON.",
      });
      return;
    }
    const dangerous = call.tool.destructive || !call.tool.readOnly;
    if (
      dangerous &&
      !window.confirm(
        `Инструмент «${call.tool.name}» может изменять данные или выполнять действия. Разрешить вызов?`,
      )
    ) {
      return;
    }
    setCalling(true);
    setCallOutput(null);
    try {
      const result = await nexusApi.mcpCallTool(call.serverId, call.tool.name, args, dangerous);
      setCallOutput({ name: call.tool.name, result });
    } catch (caught) {
      setCallOutput({
        name: call.tool.name,
        error: caught instanceof Error ? caught.message : "Вызов инструмента не удался.",
      });
    } finally {
      setCalling(false);
    }
  }

  const content = (
    <>
      <div className="inline-notice notice-block">
        <PlugIcon width={20} height={20} />
        <div>
          <strong>MCP работает по-настоящему.</strong>
          <p>
            NEXUS запускает stdio-процессы или подключается по HTTP, выполняет initialize,
            tools/list и tools/call. Опасные инструменты требуют подтверждения.
          </p>
        </div>
      </div>

      {error && (
        <div className="feedback error" role="alert">
          <AlertIcon width={18} height={18} />
          <div>
            <strong>Ошибка</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2>{editingId ? "Редактировать сервер" : "Добавить сервер"}</h2>
            <p className="muted">
              Команда, аргументы и переменные окружения сохраняются локально.
            </p>
          </div>
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              Отмена
            </button>
          )}
        </div>

        <form className="mcp-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="mcp-name">Имя</label>
              <input
                id="mcp-name"
                value={form.name}
                onChange={(event) => updateForm({ name: event.target.value })}
                placeholder="Например, filesystem"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="mcp-transport">Транспорт</label>
              <select
                id="mcp-transport"
                value={form.transport}
                onChange={(event) =>
                  updateForm({ transport: event.target.value as McpTransport })
                }
              >
                {TRANSPORTS.map((transport) => (
                  <option key={transport.id} value={transport.id}>
                    {transport.label} — {transport.hint}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.transport === "stdio" ? (
            <div className="form-row">
              <div className="field">
                <label htmlFor="mcp-command">Команда</label>
                <input
                  id="mcp-command"
                  value={form.command ?? ""}
                  onChange={(event) => updateForm({ command: event.target.value })}
                  placeholder="npx"
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="mcp-args">Аргументы — по одному в строке</label>
                <textarea
                  id="mcp-args"
                  value={argsText}
                  onChange={(event) => setArgsText(event.target.value)}
                  placeholder={"-y\n@modelcontextprotocol/server-filesystem\nC:\\Projects"}
                  rows={3}
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="mcp-url">URL сервера</label>
              <input
                id="mcp-url"
                type="url"
                value={form.url ?? ""}
                onChange={(event) => updateForm({ url: event.target.value })}
                placeholder="http://localhost:3001/mcp"
                spellCheck={false}
                autoComplete="off"
              />
              <span className="field-hint">
                Для HTTP-транспорта заголовки авторизации можно задать в переменных окружения,
                например Authorization.
              </span>
            </div>
          )}

          <div className="env-editor">
            <div className="env-editor-head">
              <div>
                <strong>Переменные окружения</strong>
                <p className="muted small">
                  Для stdio передаются процессу, для HTTP — как заголовки. Секреты не попадают в логи.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEnvRows((current) => [...current, { key: "", value: "" }])}
              >
                <PlusIcon width={14} height={14} />
                Добавить
              </button>
            </div>
            {envRows.length === 0 && <p className="muted small">Переменные не заданы.</p>}
            {envRows.map((item, index) => (
              <div className="env-row" key={index}>
                <input
                  value={item.key}
                  onChange={(event) => updateEnv(index, { key: event.target.value })}
                  placeholder="KEY"
                  spellCheck={false}
                  autoComplete="off"
                />
                <input
                  type={isSensitive(item.key) ? "password" : "text"}
                  value={item.value}
                  onChange={(event) => updateEnv(index, { value: event.target.value })}
                  placeholder="value"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => setEnvRows((current) => current.filter((_, i) => i !== index))}
                  aria-label="Удалить переменную"
                >
                  <TrashIcon width={15} height={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {editingId ? <CheckIcon width={16} height={16} /> : <PlusIcon width={17} height={17} />}
              {adding
                ? "Сохранение…"
                : editingId
                  ? "Сохранить изменения"
                  : "Добавить сервер"}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Сохранённые серверы</h2>
            <p className="muted">Реальные подключения и список инструментов</p>
          </div>
          <span className="badge">{servers.length}</span>
        </div>

        {loading ? (
          <p className="muted">Загрузка…</p>
        ) : servers.length === 0 ? (
          <div className="empty-state">
            <PlugIcon width={26} height={26} />
            <p>Серверы ещё не добавлены.</p>
            <span className="muted small">Добавьте конфигурацию выше и подключитесь.</span>
          </div>
        ) : (
          <ul className="server-list">
            {servers.map((server) => {
              const status = statuses[server.id];
              const serverError = errors[server.id];
              return (
                <li key={server.id} className="server-item server-item-stack">
                  <div className="server-row">
                    <div className="server-icon">
                      <PlugIcon width={18} height={18} />
                    </div>
                    <div className="server-main">
                      <div className="server-title">
                        <strong>{server.name}</strong>
                        <span className="badge badge-muted">{server.transport}</span>
                        {status?.connected ? (
                          <span className="badge badge-success">
                            подключено · {status.tools.length} инстр.
                          </span>
                        ) : (
                          <span className="badge badge-warning">не подключено</span>
                        )}
                      </div>
                      <div className="server-target">
                        {server.transport === "stdio"
                          ? [server.command, ...server.args].filter(Boolean).join(" ")
                          : server.url}
                      </div>
                      <div className="server-meta">
                        {server.env.length > 0 ? `Переменных: ${server.env.length}` : "Без переменных"}
                        {server.enabled ? " · включён" : " · отключён"}
                      </div>
                    </div>
                    <div className="server-actions">
                      {status?.connected ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void handleDisconnect(server)}
                          disabled={busyId === server.id}
                        >
                          Отключить
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleConnect(server)}
                          disabled={busyId === server.id || !server.enabled}
                        >
                          {busyId === server.id ? "Подключение…" : "Подключить"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => startEdit(server)}
                        title="Редактировать"
                        aria-label={`Редактировать ${server.name}`}
                      >
                        <PencilIcon width={16} height={16} />
                      </button>
                      <label className="switch" title="Включить или отключить сервер">
                        <input
                          type="checkbox"
                          checked={server.enabled}
                          disabled={busyId === server.id}
                          onChange={() => void handleToggle(server)}
                        />
                        <span className="switch-track" />
                      </label>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => void handleDelete(server)}
                        disabled={busyId === server.id}
                        title="Удалить конфигурацию"
                        aria-label={`Удалить ${server.name}`}
                      >
                        <TrashIcon width={17} height={17} />
                      </button>
                    </div>
                  </div>

                  {serverError && (
                    <div className="server-error">
                      <AlertIcon width={15} height={15} />
                      <span>{serverError}</span>
                    </div>
                  )}

                  {status?.logs && status.logs.length > 0 && (
                    <details className="server-logs">
                      <summary>Журнал подключения ({status.logs.length})</summary>
                      <pre>{status.logs.slice(-12).join("\n")}</pre>
                    </details>
                  )}

                  {status?.connected && (
                    <div className="tool-list">
                      {status.tools.length === 0 ? (
                        <p className="muted small">Сервер не предоставил инструментов.</p>
                      ) : (
                        status.tools.map((tool) => (
                          <div className="tool-item" key={tool.name}>
                            <div className="tool-main">
                              <strong>{tool.name}</strong>
                              <span className="muted small">
                                {tool.description || "Без описания"}
                              </span>
                            </div>
                            <span className={`badge ${tool.readOnly ? "badge-muted" : "badge-warning"}`}>
                              {tool.readOnly ? "read-only" : "изменяет данные"}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => startCall(server.id, tool)}
                            >
                              Вызвать
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {call && (
        <div className="card call-card">
          <div className="card-header">
            <div>
              <h2>Вызов инструмента: {call.tool.name}</h2>
              <p className="muted">
                {call.tool.description || "Инструмент MCP"} · аргументы в формате JSON.
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCall(null)}>
              Закрыть
            </button>
          </div>
          <textarea
            className="json-editor"
            value={callArgs}
            onChange={(event) => setCallArgs(event.target.value)}
            rows={8}
            spellCheck={false}
            aria-label="JSON-аргументы инструмента"
          />
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={() => void runCall()} disabled={calling}>
              <PlugIcon width={16} height={16} />
              {calling ? "Выполнение…" : "Выполнить"}
            </button>
            <span className="muted small">
              {call.tool.destructive || !call.tool.readOnly
                ? "Потребуется подтверждение."
                : "Инструмент помечен как read-only."}
            </span>
          </div>
          {callOutput && (
            <div className={`tool-output${callOutput.error ? " error" : ""}`}>
              <strong>
                {callOutput.error ? "Ошибка" : "Результат"} · {callOutput.name}
              </strong>
              <pre>{callOutput.error ?? callOutput.result?.text ?? "Пустой ответ."}</pre>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="settings-pane">{content}</div>;
  }

  return (
    <section className="view mcp-view">
      <header className="view-header">
        <div>
          <h1>MCP-серверы</h1>
          <p className="muted">Реальные подключения Model Context Protocol</p>
        </div>
        <span className="badge badge-success">stdio · HTTP · SSE</span>
      </header>
      <div className="settings-scroll">{content}</div>
    </section>
  );
}
