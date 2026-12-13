import { useEffect, useState } from "react";
import type { AppConfig, HaEntity, HaTestResult, HomeAssistantConfig } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, CheckIcon, ExternalIcon, HomeIcon, RefreshIcon, SaveIcon } from "../Icons";

interface Props {
  config: AppConfig;
  onConfigChange: (config: AppConfig) => void;
}

const DANGEROUS = ["lock", "cover", "alarm_control_panel", "valve", "garage_door"];
const TOGGLE_DOMAINS = ["light", "switch", "fan", "input_boolean", "automation"];

export function HomeAssistantSettings({ config, onConfigChange }: Props) {
  const [form, setForm] = useState<HomeAssistantConfig>(config.homeAssistant);
  const [test, setTest] = useState<HaTestResult | null>(null);
  const [entities, setEntities] = useState<HaEntity[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setForm(config.homeAssistant), [config.homeAssistant]);

  function update<K extends keyof HomeAssistantConfig>(key: K, value: HomeAssistantConfig[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setError(null);
  }

  async function save() {
    setBusy("save");
    setError(null);
    try {
      const updated = await nexusApi.saveConfig({ ...config, homeAssistant: form });
      onConfigChange(updated);
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось сохранить.");
    } finally {
      setBusy(null);
    }
  }

  async function check() {
    setBusy("test");
    setError(null);
    setTest(null);
    try {
      setTest(await nexusApi.haTestConnection(form));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Проверка не удалась.");
    } finally {
      setBusy(null);
    }
  }

  async function openHomeAssistant() {
    try {
      await nexusApi.openAllowedTarget("url", form.baseUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось открыть Home Assistant.");
    }
  }

  async function loadEntities() {
    setBusy("entities");
    setError(null);
    try {
      setEntities(await nexusApi.haEntities(form));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось получить сущности.");
    } finally {
      setBusy(null);
    }
  }

  async function loadServices() {
    setBusy("services");
    setError(null);
    try {
      setServices(await nexusApi.haServices(form));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось получить сервисы.");
    } finally {
      setBusy(null);
    }
  }

  async function call(entity: HaEntity, service: string) {
    const dangerous = DANGEROUS.includes(entity.domain);
    if (
      dangerous &&
      form.confirmDangerous &&
      !window.confirm(`Выполнить ${service} для «${entity.name}» (${entity.entityId})?`)
    ) {
      return;
    }
    setBusy(entity.entityId);
    setError(null);
    try {
      await nexusApi.haCallService(
        form,
        entity.domain,
        service,
        entity.entityId,
        null,
        dangerous,
      );
      const updated = await nexusApi.haEntities(form);
      setEntities(updated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось вызвать сервис.");
    } finally {
      setBusy(null);
    }
  }

  const filtered = entities.filter((entity) => {
    const query = filter.trim().toLowerCase();
    return (
      !query ||
      entity.name.toLowerCase().includes(query) ||
      entity.entityId.toLowerCase().includes(query)
    );
  });

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Home Assistant</h2>
            <p className="muted">REST API на вашем сервере: состояния, сервисы и управление.</p>
          </div>
          <span className={`badge ${form.enabled ? "badge-success" : "badge-muted"}`}>
            {form.enabled ? "включено" : "выключено"}
          </span>
        </div>

        <div className="field">
          <label htmlFor="ha-url">URL Home Assistant</label>
          <input
            id="ha-url"
            value={form.baseUrl}
            onChange={(event) => update("baseUrl", event.target.value)}
            placeholder="http://homeassistant.local:8123"
            spellCheck={false}
          />
        </div>

        <div className="field">
          <label htmlFor="ha-token">Долгосрочный токен доступа</label>
          <input
            id="ha-token"
            type="password"
            value={form.token}
            onChange={(event) => update("token", event.target.value)}
            autoComplete="off"
            placeholder="eyJ0eXAiOiJKV1Qi…"
          />
          <span className="field-hint">
            Профиль → Безопасность → Долгосрочные токены. Токен хранится локально.
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="ha-interval">Интервал синхронизации, сек</label>
            <input
              id="ha-interval"
              type="number"
              min={10}
              value={form.syncIntervalSecs}
              onChange={(event) => update("syncIntervalSecs", Number(event.target.value))}
            />
          </div>
          <div className="check-row">
            <label>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) => update("enabled", event.target.checked)}
              />
              Интеграция включена
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.confirmDangerous}
                onChange={(event) => update("confirmDangerous", event.target.checked)}
              />
              Подтверждать замки, двери и тревоги
            </label>
          </div>
        </div>

        {test && (
          <div className={`feedback ${test.ok ? "success" : "error"}`}>
            {test.ok ? <CheckIcon width={18} height={18} /> : <AlertIcon width={18} height={18} />}
            <div>
              <strong>{test.ok ? "Подключение работает" : "Подключение не удалось"}</strong>
              <p>{test.message} {test.ok ? `Задержка: ${test.latencyMs} мс.` : ""}</p>
            </div>
          </div>
        )}
        {error && (
          <div className="feedback error" role="alert">
            <AlertIcon width={18} height={18} />
            <div><p>{error}</p></div>
          </div>
        )}
        {saved && <div className="feedback success"><CheckIcon width={18} height={18} /><div><p>Настройки сохранены.</p></div></div>}

        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy !== null}>
            <SaveIcon width={16} height={16} />
            {busy === "save" ? "Сохранение…" : "Сохранить"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void check()} disabled={busy !== null}>
            <RefreshIcon width={16} height={16} />
            {busy === "test" ? "Проверка…" : "Проверить подключение"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void openHomeAssistant()} disabled={!form.baseUrl.trim()}>
            <ExternalIcon width={15} height={15} />
            Открыть полный интерфейс
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Устройства и сущности</h2>
            <p className="muted">Данные запрашиваются только по кнопке, не передаются модели целиком.</p>
          </div>
          <HomeIcon width={22} height={22} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadEntities()} disabled={busy !== null}>
            Загрузить сущности
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadServices()} disabled={busy !== null}>
            Загрузить сервисы
          </button>
          <input
            className="inline-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Фильтр по имени или entity_id"
          />
        </div>
        {services.length > 0 && (
          <details className="service-list">
            <summary>Сервисов доступно: {services.length}</summary>
            <p className="muted small">{services.slice(0, 120).join(", ")}</p>
          </details>
        )}
        {entities.length === 0 ? (
          <p className="muted small">Сущности ещё не загружены.</p>
        ) : (
          <ul className="entity-list">
            {filtered.slice(0, 300).map((entity) => (
              <li key={entity.entityId}>
                <div className="entity-main">
                  <strong>{entity.name}</strong>
                  <span className="muted small">{entity.entityId}</span>
                </div>
                <span className="entity-state">
                  {entity.state}{entity.unit ? ` ${entity.unit}` : ""}
                </span>
                <div className="entity-actions">
                  {TOGGLE_DOMAINS.includes(entity.domain) && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void call(entity, "toggle")}
                      disabled={busy !== null}
                    >
                      Переключить
                    </button>
                  )}
                  {entity.domain === "lock" && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void call(entity, entity.state === "locked" ? "unlock" : "lock")}
                      disabled={busy !== null}
                    >
                      {entity.state === "locked" ? "Открыть" : "Закрыть"}
                    </button>
                  )}
                  {entity.domain === "cover" && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void call(entity, entity.state === "open" ? "close_cover" : "open_cover")}
                      disabled={busy !== null}
                    >
                      {entity.state === "open" ? "Закрыть" : "Открыть"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {filtered.length > 300 && <p className="muted small">Показаны первые 300 из {filtered.length}.</p>}
      </div>
    </div>
  );
}
