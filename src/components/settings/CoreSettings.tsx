import { useEffect, useState } from "react";
import type { AppConfig, CoreCapability, CoreClientStatus, CoreConfig, CoreStatus } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, PlugIcon, RefreshIcon, SaveIcon, ShieldIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

function formatTime(value: number): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("ru-RU");
  } catch {
    return "—";
  }
}

export function CoreSettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<CoreConfig>(config.core);
  const [status, setStatus] = useState<CoreStatus | null>(null);
  const [client, setClient] = useState<CoreClientStatus | null>(null);
  const [capabilities, setCapabilities] = useState<CoreCapability[]>([]);
  const [pairingCode, setPairingCode] = useState("");
  const [deviceName, setDeviceName] = useState("Windows Desktop");
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => setForm(config.core), [config.core]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  async function refresh() {
    try {
      const next = await nexusApi.coreStatus();
      setStatus(next);
      setClient(await nexusApi.coreClientStatus());
      if (next.running) {
        setCapabilities(await nexusApi.coreCapabilities());
      } else {
        setCapabilities([]);
      }
    } catch (caught) {
      setStatus({
        running: false,
        error: caught instanceof Error ? caught.message : "Core недоступен.",
        snapshot: null,
      });
    }
  }

  function report(kind: "success" | "error", text: string) {
    setFeedback({ kind, text });
  }

  async function save() {
    setBusy("save");
    setFeedback(null);
    try {
      const nextForm = { ...form, enabled: true };
      setForm(nextForm);
      const updated = await nexusApi.saveConfig({ ...config, core: nextForm });
      onConfigChange(updated);
      setClient(await nexusApi.coreClientApplyMode(nextForm.mode, nextForm.remoteUrl));
      const next = await nexusApi.coreStart();
      setStatus(next);
      setClient(await nexusApi.coreClientStatus());
      if (next.running) {
        setCapabilities(await nexusApi.coreCapabilities());
      }
      report("success", "Настройки Core сохранены.");
    } catch (caught) {
      report("error", caught instanceof Error ? caught.message : "Не удалось сохранить настройки Core.");
    } finally {
      setBusy(null);
    }
  }

  async function run(action: string, task: () => Promise<void>) {
    setBusy(action);
    setFeedback(null);
    try {
      await task();
      await refresh();
    } catch (caught) {
      report("error", caught instanceof Error ? caught.message : "Операция не выполнена.");
    } finally {
      setBusy(null);
    }
  }

  const snapshot = status?.snapshot ?? null;

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>NEXUS Core v1</h2>
            <p className="muted">
              Единое ядро: личность, память, контекст, события, задачи и реестр возможностей.
            </p>
          </div>
          <span className={`badge ${status?.running ? "badge-success" : "badge-muted"}`}>
            {status?.running ? "работает" : "остановлен"}
          </span>
        </div>

        <div className="inline-notice notice-block">
          <ShieldIcon width={18} height={18} />
          <div>
            <strong>API доступен только с токеном устройства.</strong>
            <p>
              Каждый запрос требует Bearer-токен и проверку прав. Спаривание выполняется по
              одноразовому коду, который меняется после подключения устройства. По умолчанию сервер
              слушает только 127.0.0.1.
            </p>
          </div>
        </div>

        <div className="inline-notice notice-block">
          <div>
            <strong>Локальное ядро всегда запускается вместе с Desktop.</strong>
            <p className="muted small">Подключение к серверу добавляет общую память и синхронизацию, не отключая локальные данные и функции.</p>
          </div>
        </div>

        <div className="card-header">
          <div>
            <h2>Режим работы</h2>
            <p className="muted">Локальные Markdown-файлы памяти остаются источником данных этого устройства.</p>
          </div>
          <span className={`badge ${client?.mode === "connected" ? (client.connected ? "badge-success" : "badge-muted") : "badge-muted"}`}>
            {client?.mode === "connected" ? (client.connected ? "подключено" : "нет связи") : "автономно"}
          </span>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="core-mode">Режим</label>
            <select id="core-mode" value={form.mode} onChange={(event) => setForm((current) => ({ ...current, mode: event.target.value as CoreConfig["mode"] }))}>
              <option value="local">Standalone · только этот ПК</option>
              <option value="connected">Connected · общая экосистема</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="core-remote-url">Адрес центрального Core</label>
            <input id="core-remote-url" value={form.remoteUrl} onChange={(event) => setForm((current) => ({ ...current, remoteUrl: event.target.value }))} placeholder="https://nexus.example" spellCheck={false} />
            <span className="field-hint">Для удалённого подключения требуется HTTPS.</span>
          </div>
        </div>
        {form.mode === "connected" && <>
          <div className="form-row">
            <div className="field">
              <label htmlFor="core-device-name">Имя устройства</label>
              <input id="core-device-name" value={deviceName} onChange={(event) => setDeviceName(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="core-pair-code">Код спаривания</label>
              <input id="core-pair-code" value={pairingCode} onChange={(event) => setPairingCode(event.target.value.toUpperCase())} placeholder="ABCD2345" autoComplete="one-time-code" />
            </div>
          </div>
          <div className="info-grid">
            <div><span className="info-label">Последняя успешная синхронизация</span><strong>{client?.lastSyncAt ? formatTime(client.lastSyncAt) : "ещё не выполнялась"}</strong></div>
            <div><span className="info-label">Ожидает отправки</span><strong>{client?.pending ?? 0}</strong></div>
            <div><span className="info-label">Адрес подключения</span><strong title={client?.remoteUrl}>{client?.remoteUrl || form.remoteUrl || "не задан"}</strong></div>
          </div>
          {client?.lastError && <div className="feedback error"><AlertIcon width={18} height={18} /><div><p>{client.lastError}</p></div></div>}
          <div className="form-actions">
            <button type="button" className="btn btn-primary" disabled={busy !== null || !form.remoteUrl.trim() || !pairingCode.trim()} onClick={() => void run("pair", async () => { setClient(await nexusApi.coreClientPair(form.remoteUrl, pairingCode, deviceName)); setForm((current) => ({ ...current, mode: "connected", remoteUrl: form.remoteUrl, enabled: true })); setPairingCode(""); report("success", "Устройство подключено. Локальная очередь сохранена."); })}>Спарить устройство</button>
              <button type="button" className="btn btn-ghost" disabled={busy !== null || !form.remoteUrl.trim()} onClick={() => void run("connect", async () => { setClient(await nexusApi.coreClientRetry(form.remoteUrl)); report("success", "Подключение проверено."); })}>Повторить подключение</button>
            <button type="button" className="btn btn-ghost" disabled={busy !== null || !client?.tokenStored} onClick={() => void run("disconnect", async () => { setClient(await nexusApi.coreClientDisconnect()); report("success", "Включён автономный режим. Очередь сохранена."); })}>Отключиться</button>
            <button type="button" className="btn btn-ghost" disabled={busy !== null || !client?.tokenStored} onClick={() => void run("sync", async () => { setClient(await nexusApi.coreClientSync()); report("success", "Синхронизация завершена."); })}><RefreshIcon width={16} height={16} />Синхронизировать сейчас</button>
          </div>
          {!!client?.conflicts.length && <div className="feature-list">
            <h3>Конфликты памяти · {client.conflicts.length}</h3>
            {client.conflicts.map((conflict) => <div key={`${conflict.id}-${conflict.detectedAt}`}>
              <strong>{conflict.id} · серверная версия {conflict.serverVersion}</strong>
              <p className="muted small">{conflict.reason}</p>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => void run(`conflict-local-${conflict.detectedAt}`, async () => { setClient(await nexusApi.coreClientResolveConflict(conflict.id, conflict.detectedAt, "local")); report("success", "Локальная версия поставлена в очередь поверх серверной."); })}>Оставить локальную</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => void run(`conflict-server-${conflict.detectedAt}`, async () => { setClient(await nexusApi.coreClientResolveConflict(conflict.id, conflict.detectedAt, "server")); report("success", "Серверная версия принята; прежний Markdown сохранён в резервной копии."); })}>Принять серверную</button>
              </div>
            </div>)}
          </div>}
        </>}

        <div className="form-row">
          <div className="field">
            <label htmlFor="core-bind">Адрес привязки</label>
            <input
              id="core-bind"
              value={form.bind}
              onChange={(event) => setForm((current) => ({ ...current, bind: event.target.value }))}
              placeholder="127.0.0.1"
              spellCheck={false}
            />
            <span className="field-hint">0.0.0.0 — доступ из локальной сети, только с авторизацией.</span>
          </div>
          <div className="field">
            <label htmlFor="core-port">Порт</label>
            <input
              id="core-port"
              type="number"
              min={1}
              max={65535}
              value={form.port}
              onChange={(event) => setForm((current) => ({ ...current, port: Number(event.target.value) }))}
            />
            <span className="field-hint">При занятом порте Core попробует следующие 10 значений.</span>
          </div>
        </div>

        {feedback && (
          <div className={`feedback ${feedback.kind}`}>
            {feedback.kind === "success" ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
            <div><p>{feedback.text}</p></div>
          </div>
        )}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy !== null}>
            <SaveIcon width={16} height={16} />
            {busy === "save" ? "Сохранение…" : "Сохранить"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void run("refresh", async () => undefined)}
            disabled={busy !== null}
          >
            <RefreshIcon width={16} height={16} />
            Обновить
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              void run("ai", async () => {
                await nexusApi.coreSyncAi();
                report("success", "AI Gateway использует настройки провайдера Desktop.");
              })
            }
            disabled={busy !== null || !status?.running}
          >
            Синхронизировать AI
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              void run("memory", async () => {
                const count = await nexusApi.coreImportMemory();
                report("success", `Импортировано файлов памяти: ${count}.`);
              })
            }
            disabled={busy !== null || !status?.running}
          >
            Импортировать память
          </button>
        </div>

        {status?.error && !status.running && (
          <div className="feedback error">
            <AlertIcon width={18} height={18} />
            <div><p>{status.error}</p></div>
          </div>
        )}
      </div>

      {snapshot && (
        <>
          <div className="card">
            <div className="card-header">
              <div>
                <h2>Состояние</h2>
                <p className="muted">Данные локального хранилища Core.</p>
              </div>
              <span className="badge badge-muted">API v{snapshot.apiVersion}</span>
            </div>

            <div className="info-grid">
              <div>
                <span className="info-label">Endpoint</span>
                <strong title={snapshot.endpoint}>{snapshot.endpoint}</strong>
              </div>
              <div>
                <span className="info-label">Личность</span>
                <strong>версия {snapshot.identityVersion}</strong>
              </div>
              <div>
                <span className="info-label">AI Gateway</span>
                <strong title={snapshot.aiModel}>
                  {snapshot.aiConfigured ? snapshot.aiModel || "настроен" : "не настроен"}
                </strong>
              </div>
              <div>
                <span className="info-label">Записи памяти</span>
                <strong>{snapshot.memoryCount}</strong>
              </div>
              <div>
                <span className="info-label">Устройства</span>
                <strong>
                  {snapshot.activeDevices} активных / {snapshot.deviceCount}
                </strong>
              </div>
              <div>
                <span className="info-label">Задачи</span>
                <strong>
                  {snapshot.runningTasks} в работе / {snapshot.taskCount}
                </strong>
              </div>
              <div>
                <span className="info-label">Возможности</span>
                <strong>{snapshot.capabilityCount}</strong>
              </div>
              <div>
                <span className="info-label">Событий</span>
                <strong>{snapshot.eventSeq}</strong>
              </div>
              <div>
                <span className="info-label">Запущен</span>
                <strong>{formatTime(snapshot.startedAt)}</strong>
              </div>
            </div>

            <p className="muted small">Хранилище: {snapshot.storePath}</p>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2>Подключение устройств</h2>
                <p className="muted">Mobile, Speaker, TV-Man и игровые клиенты используют один Core.</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  void run("pairing", async () => {
                    setPairingCode(await nexusApi.corePairingCode());
                  })
                }
                disabled={busy !== null}
              >
                <PlugIcon width={16} height={16} />
                Код спаривания
              </button>
            </div>

            {pairingCode ? (
              <div className="info-grid">
                <div>
                  <span className="info-label">Одноразовый код</span>
                  <strong style={{ letterSpacing: "0.18em" }}>{pairingCode}</strong>
                </div>
              </div>
            ) : (
              <p className="muted small">
                Код показывается только по запросу и меняется после подключения нового устройства.
              </p>
            )}

            {snapshot.devices.length === 0 ? (
              <p className="muted small">Пока нет подключённых устройств.</p>
            ) : (
              <div className="info-grid">
                {snapshot.devices.map((device) => (
                  <div key={device.id}>
                    <span className="info-label">
                      {device.kind} · {device.revoked ? "отозвано" : "активно"}
                    </span>
                    <strong title={device.id}>{device.name}</strong>
                    <span className="muted small">Последняя активность: {formatTime(device.lastSeenAt)}</span>
                    {!device.revoked && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          if (!window.confirm(`Отозвать доступ устройства «${device.name}»?`)) return;
                          void run(`revoke-${device.id}`, async () => {
                            await nexusApi.coreRevokeDevice(device.id);
                            report("success", "Доступ устройства отозван.");
                          });
                        }}
                        disabled={busy !== null}
                      >
                        Отозвать
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2>Возможности</h2>
                <p className="muted">Реестр показывает только реально доступные компоненты.</p>
              </div>
              <span className="badge badge-muted">{capabilities.length}</span>
            </div>

            {capabilities.length === 0 ? (
              <p className="muted small">Реестр пуст или Core остановлен.</p>
            ) : (
              <div className="info-grid">
                {capabilities.map((item) => (
                  <div key={item.id}>
                    <span className="info-label">
                      {item.source} · {item.kind}
                    </span>
                    <strong title={item.description}>{item.name}</strong>
                    <span className="muted small">{item.available ? "доступно" : "недоступно"}</span>
                    <span className="muted small" title={item.id}>{item.id}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2>Последние события</h2>
                <p className="muted">Единая шина событий Core.</p>
              </div>
            </div>
            {snapshot.events.length === 0 ? (
              <p className="muted small">Событий пока нет.</p>
            ) : (
              <div className="feature-list">
                {snapshot.events.map((event) => (
                  <span key={event.seq}>
                    #{event.seq} · {event.kind} · {formatTime(event.createdAt)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
