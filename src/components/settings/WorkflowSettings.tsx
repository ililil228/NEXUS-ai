import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  AppConfig,
  InstalledApp,
  Workflow,
  WorkflowNode,
  WorkflowStepResult,
} from "../../types";
import { nexusApi } from "../../services/nexus";
import { CheckIcon, PlayIcon, PlusIcon, RefreshIcon, SaveIcon, StopIcon, TrashIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

const APPS = [
  ["chrome", "Google Chrome"],
  ["msedge", "Microsoft Edge"],
  ["firefox", "Firefox"],
  ["notepad", "Блокнот"],
  ["calc", "Калькулятор"],
  ["explorer", "Проводник"],
  ["code", "VS Code"],
  ["opencode", "OpenCode"],
  ["telegram", "Telegram"],
  ["spotify", "Spotify"],
  ["steam", "Steam"],
  ["discord", "Discord"],
] as const;

const NODE_TYPES: Array<[string, string, string]> = [
  ["trigger.manual", "Ручной запуск", "Сценарий запускается кнопкой «Запустить»."],
  ["trigger.voice", "Голосовая команда", "Фраза-триггер для будущего прослушивания."],
  ["trigger.schedule", "Расписание", "Cron-выражение для будущего планировщика."],
  ["trigger.app", "Запуск приложения", "Событие запуска указанной программы."],
  ["condition.confirm", "Подтверждение", "Запрос подтверждения перед опасными шагами."],
  ["condition.if", "Условие if/else", "Сравнение двух значений."],
  ["action.set_variable", "Переменная", "Сохраняет значение для последующих шагов через {{имя}}."],
  ["action.open_url", "Открыть URL", "Открывает ссылку в браузере по умолчанию."],
  ["action.open_app", "Открыть приложение", "Запускает программу из белого списка или найденную на ПК."],
  ["action.open_opencode", "Открыть OpenCode", "Запускает OpenCode."],
  ["action.music", "Включить музыку", "Открывает плейлист, ссылку или локальный аудиофайл."],
  ["action.file", "Файл", "Читает или записывает файл в папке пользователя."],
  ["action.clipboard", "Буфер обмена", "Копирует или читает текст."],
  ["action.delay", "Пауза", "Ждёт указанное время перед следующим шагом."],
  ["action.notify", "Уведомление", "Показывает системное уведомление Windows."],
  ["action.tts", "Сказать ответ", "Озвучивает текст системным голосом."],
  ["action.ai", "AI-запрос", "Отправляет запрос текущему AI-провайдеру."],
  ["action.ha", "Home Assistant", "Вызывает сервис Home Assistant."],
  ["action.mcp", "MCP tool", "Вызывает инструмент подключённого MCP-сервера."],
  ["action.memory", "Обновить память", "Заготовка: память меняется вручную."],
];

const DANGEROUS = new Set([
  "action.open_url",
  "action.open_app",
  "action.open_opencode",
  "action.music",
  "action.file",
  "action.clipboard",
  "action.notify",
  "action.tts",
  "action.ai",
  "action.ha",
  "action.mcp",
]);

function defaultConfig(kind: string): Record<string, unknown> {
  switch (kind) {
    case "action.open_url":
      return { url: "https://" };
    case "action.open_app":
      return { app: "chrome", args: "", path: "", useScan: false };
    case "action.open_opencode":
      return { args: "" };
    case "action.music":
      return { target: "" };
    case "action.file":
      return { operation: "read", path: "", content: "" };
    case "action.clipboard":
      return { operation: "set", text: "" };
    case "action.delay":
      return { ms: 1000 };
    case "action.notify":
      return { title: "NEXUS", message: "" };
    case "action.tts":
      return { text: "" };
    case "action.ai":
      return { prompt: "" };
    case "action.ha":
      return { domain: "light", service: "turn_on", entityId: "", data: "" };
    case "action.mcp":
      return { serverId: "", tool: "", arguments: "{}" };
    case "trigger.voice":
      return { phrase: "нексус" };
    case "trigger.schedule":
      return { cron: "0 9 * * *" };
    case "trigger.app":
      return { app: "chrome" };
    case "condition.if":
      return { left: "", operator: "==", right: "" };
    case "condition.confirm":
      return { message: "Подтвердить действие?" };
    case "action.set_variable":
      return { name: "value", value: "" };
    default:
      return {};
  }
}

function nodeTitle(kind: string): string {
  return NODE_TYPES.find(([id]) => id === kind)?.[1] ?? kind;
}

function summarize(node: WorkflowNode): string {
  const config = node.config ?? {};
  const value = (key: string) => String(config[key] ?? "");
  switch (node.kind) {
    case "action.open_url":
      return value("url");
    case "action.open_app": {
      if (node.config.useScan === true) {
        return value("path") ? value("path").split("\\").pop() ?? value("path") : "не выбрана";
      }
      return APPS.find(([id]) => id === value("app"))?.[1] ?? value("app");
    }
    case "action.music":
      return value("target") || "не выбрано";
    case "action.file":
      return `${value("operation") === "read" ? "Чтение" : "Запись"}: ${value("path")}`;
    case "action.clipboard":
      return value("operation") === "get" ? "Прочитать буфер" : `Скопировать: ${value("text")}`;
    case "action.delay":
      return `${value("ms") || 1000} мс`;
    case "action.notify":
      return value("message");
    case "action.ai":
      return value("prompt");
    case "action.ha":
      return `${value("domain")}.${value("service")} → ${value("entityId")}`;
    case "action.mcp":
      return `${value("serverId")} · ${value("tool")}`;
    case "action.tts":
      return value("text");
    case "action.set_variable":
      return `${value("name")} = ${value("value")}`;
    case "trigger.voice":
      return `Фраза: ${value("phrase")}`;
    case "trigger.schedule":
      return value("cron");
    default:
      return node.kind;
  }
}

function makeWorkflow(): Workflow {
  return { id: `flow-${Date.now()}`, name: "Новый сценарий", enabled: false, nodes: [], edges: [] };
}

function withChain(nodes: WorkflowNode[], edges: Workflow["edges"]): Workflow["edges"] {
  const kept = edges.filter((edge) =>
    nodes.some((node) => node.id === edge.from) && nodes.some((node) => node.id === edge.to),
  );
  const chain = nodes.slice(1).map((node, index) => ({
    id: `edge-${nodes[index].id}-${node.id}`,
    from: nodes[index].id,
    to: node.id,
  }));
  const extra = kept.filter((edge) => !chain.some((item) => item.from === edge.from && item.to === edge.to));
  return [...chain, ...extra];
}

export function WorkflowSettings({ config, onConfigChange }: Props) {
  const [items, setItems] = useState<Workflow[]>(config.workflows ?? []);
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [results, setResults] = useState<WorkflowStepResult[] | null>(null);
  const runIdRef = useRef("");

  useEffect(() => setItems(config.workflows ?? []), [config.workflows]);

  const active = items.find((item) => item.id === activeId) ?? null;
  const selected = active?.nodes.find((node) => node.id === selectedNodeId) ?? null;

  function addWorkflow() {
    const workflow = makeWorkflow();
    setItems((all) => [...all, workflow]);
    setActiveId(workflow.id);
    setSelectedNodeId(null);
    setResults(null);
  }

  function patchWorkflow(patch: Partial<Workflow>) {
    setItems((all) => all.map((item) => (item.id === activeId ? { ...item, ...patch } : item)));
  }

  function addNode(kind: string) {
    if (!active) return;
    const node: WorkflowNode = {
      id: `node-${Date.now()}`,
      kind,
      title: nodeTitle(kind),
      x: 0,
      y: 0,
      config: defaultConfig(kind),
    };
    const nodes = [...active.nodes, node];
    patchWorkflow({ nodes, edges: withChain(nodes, active.edges) });
    setSelectedNodeId(node.id);
    setResults(null);
  }

  function updateNodeConfig(nodeId: string, key: string, value: unknown) {
    if (!active) return;
    const nodes = active.nodes.map((node) =>
      node.id === nodeId ? { ...node, config: { ...node.config, [key]: value } } : node,
    );
    patchWorkflow({ nodes });
  }

  function moveNode(nodeId: string, direction: -1 | 1) {
    if (!active) return;
    const index = active.nodes.findIndex((node) => node.id === nodeId);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= active.nodes.length) return;
    const nodes = [...active.nodes];
    [nodes[index], nodes[next]] = [nodes[next], nodes[index]];
    patchWorkflow({ nodes, edges: withChain(nodes, active.edges) });
  }

  function removeNode(nodeId: string) {
    if (!active) return;
    const nodes = active.nodes.filter((node) => node.id !== nodeId);
    patchWorkflow({ nodes, edges: withChain(nodes, active.edges) });
    setSelectedNodeId((current) => (current === nodeId ? null : current));
    setResults(null);
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const saved = await nexusApi.saveConfig({ ...config, workflows: items });
      onConfigChange(saved);
      setMessage("Сценарии сохранены. Запуск доступен вручную кнопкой «Запустить».");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить сценарии.");
    } finally {
      setSaving(false);
    }
  }

  async function run() {
    if (!active) return;
    if (active.nodes.length === 0) {
      setMessage("Добавьте хотя бы один узел.");
      return;
    }
    const dangerous = active.nodes.filter((node) => DANGEROUS.has(node.kind));
    const needsConfirm = dangerous.length > 0
      || active.nodes.some((node) => node.kind === "condition.confirm");
    if (needsConfirm) {
      const names = dangerous.length > 0
        ? Array.from(new Set(dangerous.map((node) => node.title))).join(", ")
        : "запрос подтверждения";
      if (!window.confirm(`Сценарий выполнит действия: ${names}.\nПродолжить?`)) return;
    }
    const runId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `wf-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    runIdRef.current = runId;
    setRunning(true);
    setMessage("");
    setResults(null);
    try {
      // confirmed is only true when the user actually approved the prompt.
      const outcome = await nexusApi.runWorkflow(active, needsConfirm, runId);
      setResults(outcome);
      const cancelled = outcome.some((step) => step.detail === "Сценарий отменён пользователем.");
      const errors = outcome.filter((step) => step.status === "error").length;
      setMessage(
        cancelled
          ? "Сценарий отменён."
          : errors > 0
            ? `Выполнение остановлено: ошибок ${errors}.`
            : "Сценарий выполнен.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось выполнить сценарий.");
    } finally {
      if (runIdRef.current === runId) runIdRef.current = "";
      setRunning(false);
    }
  }

  async function stop() {
    const runId = runIdRef.current;
    if (!runId) return;
    setMessage("Запрашиваю остановку сценария…");
    try {
      const cancelled = await nexusApi.cancelWorkflow(runId);
      if (!cancelled) setMessage("Сценарий уже завершён.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось остановить сценарий.");
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Визуальные сценарии</h2>
            <p className="muted">
              Узлы выполняются по связям сценария; условие может остановить цепочку. Опасные действия
              спрашивают подтверждение, путь к файлам ограничен папкой пользователя.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={addWorkflow}>
            <PlusIcon width={16} height={16} />Сценарий
          </button>
        </div>

        <div className="workflow-layout">
          <div className="workflow-list">
            {items.length === 0 && <p className="muted small">Пока нет сценариев.</p>}
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`workflow-item${item.id === activeId ? " active" : ""}`}
                onClick={() => {
                  setActiveId(item.id);
                  setSelectedNodeId(null);
                  setResults(null);
                }}
              >
                <span>{item.name}</span>
                <small className="muted">{item.nodes.length} узл.</small>
              </button>
            ))}
          </div>

          {active ? (
            <div className="workflow-editor">
              <div className="form-row">
                <div className="field">
                  <label htmlFor="flow-name">Название</label>
                  <input
                    id="flow-name"
                    value={active.name}
                    onChange={(event) => patchWorkflow({ name: event.target.value })}
                  />
                </div>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={active.enabled}
                    onChange={(event) => patchWorkflow({ enabled: event.target.checked })}
                  />
                  Включён
                </label>
                <button
                  type="button"
                  className="icon-btn"
                  title="Удалить сценарий"
                  aria-label="Удалить сценарий"
                  onClick={() => {
                    setItems((all) => all.filter((item) => item.id !== active.id));
                    setActiveId(null);
                    setSelectedNodeId(null);
                    setResults(null);
                  }}
                >
                  <TrashIcon width={17} height={17} />
                </button>
              </div>

              <div className="workflow-toolbar">
                {NODE_TYPES.map(([kind, title, hint]) => (
                  <button
                    key={kind}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title={hint}
                    onClick={() => addNode(kind)}
                  >
                    <PlusIcon width={14} height={14} />
                    {title}
                  </button>
                ))}
              </div>

              <div className="workflow-canvas">
                {active.nodes.length === 0 ? (
                  <span className="muted">Добавьте узел, чтобы начать сценарий</span>
                ) : (
                  active.nodes.map((node, index) => (
                    <div
                      key={node.id}
                      className={`workflow-node${node.id === selectedNodeId ? " active" : ""}`}
                      onClick={() => setSelectedNodeId(node.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") setSelectedNodeId(node.id);
                      }}
                    >
                      <small>
                        {index + 1} · {node.kind}
                      </small>
                      <strong>{node.title}</strong>
                      <span className="workflow-node-value">{summarize(node)}</span>
                      <div className="workflow-node-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Выше"
                          aria-label="Переместить выше"
                          disabled={index === 0}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveNode(node.id, -1);
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Ниже"
                          aria-label="Переместить ниже"
                          disabled={index === active.nodes.length - 1}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveNode(node.id, 1);
                          }}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Удалить узел"
                          aria-label="Удалить узел"
                          onClick={(event) => {
                            event.stopPropagation();
                            removeNode(node.id);
                          }}
                        >
                          <TrashIcon width={15} height={15} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {selected && (
                <div className="workflow-config">
                  <div className="workflow-config-head">
                    <div>
                      <strong>Настройка узла</strong>
                      <p className="muted small">
                        {NODE_TYPES.find(([id]) => id === selected.kind)?.[2] ?? selected.kind}
                      </p>
                    </div>
                  </div>
                  <NodeConfig node={selected} onChange={(key, value) => updateNodeConfig(selected.id, key, value)} />
                </div>
              )}

              <div className="inline-notice notice-block">
                <div>
                  <strong>Как это работает</strong>
                  <p>
                    Кнопка «Запустить» выполняет узлы по порядку прямо сейчас. Триггеры и условия
                    сохраняются, но фоновый планировщик ещё не включён — это следующий этап.
                  </p>
                </div>
              </div>

              {results && (
                <div className="workflow-results">
                  {results.map((step) => (
                    <div key={step.nodeId} className={`workflow-result ${step.status}`}>
                      <strong>{step.title}</strong>
                      <span>{step.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="workflow-empty muted">Создайте сценарий для редактирования.</div>
          )}
        </div>

        {message && (
          <div className="feedback success">
            <CheckIcon width={17} height={17} />
            <p>{message}</p>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <SaveIcon width={16} height={16} />Сохранить сценарии
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void (running ? stop() : run())}
            disabled={!active}
          >
            {running ? <StopIcon width={16} height={16} /> : <PlayIcon width={16} height={16} />}
            {running ? "Остановить" : "Запустить"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NodeConfig({
  node,
  onChange,
}: {
  node: WorkflowNode;
  onChange: (key: string, value: unknown) => void;
}) {
  const value = (key: string) => String(node.config[key] ?? "");
  const useScan = node.config.useScan === true;
  const [scanned, setScanned] = useState<InstalledApp[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");

  async function scanApps() {
    setScanning(true);
    setScanError("");
    try {
      const list = await nexusApi.scanInstalledApps();
      setScanned(list);
      if (list.length === 0) setScanError("Программы не найдены в меню «Пуск».");
    } catch (caught) {
      setScanError(caught instanceof Error ? caught.message : "Не удалось просканировать программы.");
    } finally {
      setScanning(false);
    }
  }

  switch (node.kind) {
    case "action.open_url":
      return (
        <Field label="URL" hint="Только ссылки http:// или https://.">
          <input value={value("url")} onChange={(event) => onChange("url", event.target.value)} placeholder="https://example.com" />
        </Field>
      );
    case "action.open_app":
      return (
        <>
          <Field label="Способ выбора" hint="Можно взять программу из белого списка или найти установленную на ПК.">
            <select
              value={useScan ? "scan" : "builtin"}
              onChange={(event) => {
                const scan = event.target.value === "scan";
                onChange("useScan", scan);
                if (scan) {
                  onChange("path", "");
                } else {
                  onChange("path", "");
                }
              }}
            >
              <option value="builtin">Встроенный белый список</option>
              <option value="scan">Найти на компьютере</option>
            </select>
          </Field>
          {useScan ? (
            <>
              <Field label="Установленная программа" hint="Сканируются ярлыки меню «Пуск» и рабочего стола.">
                <select
                  value={value("path")}
                  onChange={(event) => onChange("path", event.target.value)}
                >
                  <option value="">— выберите программу —</option>
                  {scanned.map((app) => (
                    <option key={app.id} value={app.path}>
                      {app.name} · {app.source}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="form-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void scanApps()} disabled={scanning}>
                  <RefreshIcon width={15} height={15} />
                  {scanning ? "Сканирование…" : "Сканировать программы"}
                </button>
                {scanned.length > 0 && <span className="muted small">Найдено: {scanned.length}</span>}
              </div>
              {scanError && <p className="muted small">{scanError}</p>}
              {value("path") && <p className="field-hint">Путь: {value("path")}</p>}
            </>
          ) : (
            <Field label="Приложение" hint="Белый список: другие программы запускать нельзя.">
              <select value={value("app") || "chrome"} onChange={(event) => onChange("app", event.target.value)}>
                {APPS.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Аргументы" hint="Необязательно. Передаются приложению через пробел.">
            <input value={value("args")} onChange={(event) => onChange("args", event.target.value)} placeholder="--new-window" />
          </Field>
        </>
      );
    case "action.music":
      return (
        <>
          <Field
            label="Плейлист, ссылка или файл"
            hint="Примеры: https://music.yandex.ru/…, spotify:playlist:…, C:\Users\Имя\Music\track.mp3"
          >
            <input
              value={value("target")}
              onChange={(event) => onChange("target", event.target.value)}
              placeholder="https://… или абсолютный путь к аудио"
            />
          </Field>
          <p className="muted small">
            Ссылки открываются в браузере или приложении по умолчанию. Локальные файлы разрешены только внутри папки
            пользователя (mp3, wav, flac, m4a, ogg, opus, aac, wma, mp4).
          </p>
        </>
      );
    case "action.open_opencode":
      return (
        <Field label="Аргументы OpenCode" hint="Необязательно. Путь задаётся переменной NEXUS_OPENCODE_PATH.">
          <input value={value("args")} onChange={(event) => onChange("args", event.target.value)} />
        </Field>
      );
    case "action.file":
      return (
        <>
          <Field label="Операция" hint="Доступ только внутри папки пользователя.">
            <select value={value("operation") || "read"} onChange={(event) => onChange("operation", event.target.value)}>
              <option value="read">Прочитать файл</option>
              <option value="write">Записать файл</option>
            </select>
          </Field>
          <Field label="Абсолютный путь" hint="Например: C:\Users\Имя\Documents\todo.txt">
            <input value={value("path")} onChange={(event) => onChange("path", event.target.value)} />
          </Field>
          {value("operation") === "write" && (
            <Field label="Содержимое" hint="Полностью заменит файл.">
              <textarea rows={4} value={value("content")} onChange={(event) => onChange("content", event.target.value)} />
            </Field>
          )}
        </>
      );
    case "action.clipboard":
      return (
        <>
          <Field label="Операция" hint="Запись требует подтверждения; чтение — нет.">
            <select value={value("operation") || "set"} onChange={(event) => onChange("operation", event.target.value)}>
              <option value="set">Скопировать текст</option>
              <option value="get">Прочитать буфер</option>
            </select>
          </Field>
          {value("operation") !== "get" && (
            <Field label="Текст" hint="Попадёт в буфер обмена Windows.">
              <textarea rows={3} value={value("text")} onChange={(event) => onChange("text", event.target.value)} />
            </Field>
          )}
        </>
      );
    case "action.delay":
      return (
        <Field label="Пауза, мс" hint="От 1 до 30000 миллисекунд.">
          <input type="number" min={1} max={30000} value={value("ms") || 1000} onChange={(event) => onChange("ms", Number(event.target.value))} />
        </Field>
      );
    case "action.notify":
      return (
        <>
          <Field label="Заголовок" hint="Показывается в системном уведомлении Windows.">
            <input value={value("title")} onChange={(event) => onChange("title", event.target.value)} />
          </Field>
          <Field label="Текст" hint="Короткое сообщение.">
            <input value={value("message")} onChange={(event) => onChange("message", event.target.value)} />
          </Field>
        </>
      );
    case "action.tts":
      return (
        <Field label="Текст" hint="Озвучивается системным голосом Windows.">
          <textarea rows={3} value={value("text")} onChange={(event) => onChange("text", event.target.value)} />
        </Field>
      );
    case "action.ai":
      return (
        <Field label="Запрос к AI" hint="Использует провайдера и модель из вкладки AI.">
          <textarea rows={4} value={value("prompt")} onChange={(event) => onChange("prompt", event.target.value)} />
        </Field>
      );
    case "action.set_variable":
      return (
        <>
          <Field label="Имя переменной" hint="Латинские буквы, цифры и _. Используйте {{имя}} в других шагах.">
            <input value={value("name")} onChange={(event) => onChange("name", event.target.value)} />
          </Field>
          <Field label="Значение" hint="Может содержать подстановки {{другая_переменная}}.">
            <textarea rows={2} value={value("value")} onChange={(event) => onChange("value", event.target.value)} />
          </Field>
        </>
      );
    case "action.ha":
      return (
        <>
          <div className="form-row">
            <Field label="Домен" hint="Например: light, switch, scene.">
              <input value={value("domain")} onChange={(event) => onChange("domain", event.target.value)} />
            </Field>
            <Field label="Сервис" hint="Например: turn_on, turn_off.">
              <input value={value("service")} onChange={(event) => onChange("service", event.target.value)} />
            </Field>
          </div>
          <Field label="entity_id" hint="Например: light.kitchen.">
            <input value={value("entityId")} onChange={(event) => onChange("entityId", event.target.value)} />
          </Field>
          <Field label="Данные (JSON)" hint={'Необязательно. Например: {"brightness": 120}'}>
            <textarea rows={3} value={value("data")} onChange={(event) => onChange("data", event.target.value)} />
          </Field>
        </>
      );
    case "action.mcp":
      return (
        <>
          <Field label="ID сервера" hint="Возьмите ID на вкладке MCP.">
            <input value={value("serverId")} onChange={(event) => onChange("serverId", event.target.value)} />
          </Field>
          <Field label="Инструмент" hint="Имя tool из подключённого MCP-сервера.">
            <input value={value("tool")} onChange={(event) => onChange("tool", event.target.value)} />
          </Field>
          <Field label="Аргументы (JSON)" hint="Объект с параметрами инструмента.">
            <textarea rows={4} value={value("arguments") || "{}"} onChange={(event) => onChange("arguments", event.target.value)} />
          </Field>
        </>
      );
    case "trigger.voice":
      return (
        <Field label="Фраза" hint="Пока сохраняется для будущего wake-word триггера.">
          <input value={value("phrase")} onChange={(event) => onChange("phrase", event.target.value)} />
        </Field>
      );
    case "trigger.schedule":
      return (
        <Field label="Cron" hint="Например: 0 9 * * * — каждый день в 09:00. Планировщик пока выключен.">
          <input value={value("cron")} onChange={(event) => onChange("cron", event.target.value)} />
        </Field>
      );
    case "trigger.app":
      return (
        <Field label="Приложение" hint="Событие запуска этой программы.">
          <select value={value("app") || "chrome"} onChange={(event) => onChange("app", event.target.value)}>
            {APPS.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </Field>
      );
    case "condition.if":
      return (
        <div className="form-row">
          <Field label="Значение" hint="Левая часть сравнения.">
            <input value={value("left")} onChange={(event) => onChange("left", event.target.value)} />
          </Field>
          <Field label="Оператор" hint="Сравнение строк.">
            <select value={value("operator") || "=="} onChange={(event) => onChange("operator", event.target.value)}>
              <option value="==">равно</option>
              <option value="!=">не равно</option>
              <option value="contains">содержит</option>
            </select>
          </Field>
          <Field label="Другое значение" hint="Правая часть сравнения.">
            <input value={value("right")} onChange={(event) => onChange("right", event.target.value)} />
          </Field>
        </div>
      );
    case "condition.confirm":
      return (
        <Field label="Текст подтверждения" hint="Показывается перед опасным шагом.">
          <input value={value("message")} onChange={(event) => onChange("message", event.target.value)} />
        </Field>
      );
    case "action.memory":
      return (
        <p className="muted small">
          Память намеренно не изменяется из сценариев: используйте вкладку «Общая память», чтобы
          сохранять версии и резервные копии.
        </p>
      );
    default:
      return <p className="muted small">Для этого узла нет дополнительных параметров.</p>;
  }
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}
