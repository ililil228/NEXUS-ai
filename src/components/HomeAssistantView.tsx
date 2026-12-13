import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import type { AppConfig, HaEntity, HaOverview } from "../types";
import { nexusApi } from "../services/nexus";
import {
  AlertIcon,
  CameraIcon,
  CheckIcon,
  ExternalIcon,
  HomeIcon,
  LightIcon,
  RefreshIcon,
  SettingsIcon,
  ThermometerIcon,
} from "./Icons";

type Section = "all" | "light" | "climate" | "sensor" | "camera" | "automation" | "scene" | "other";

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: "all", label: "Все" },
  { id: "light", label: "Свет" },
  { id: "climate", label: "Климат" },
  { id: "sensor", label: "Датчики" },
  { id: "camera", label: "Камеры" },
  { id: "automation", label: "Автоматизации" },
  { id: "scene", label: "Сценарии" },
  { id: "other", label: "Другое" },
];

function sectionFor(domain: string): Section {
  if (domain === "light") return "light";
  if (domain === "climate") return "climate";
  if (["sensor", "binary_sensor", "weather"].includes(domain)) return "sensor";
  if (domain === "camera") return "camera";
  if (domain === "automation") return "automation";
  if (domain === "scene" || domain === "script") return "scene";
  return "other";
}

function displayState(entity: HaEntity): string {
  const attrs = entity.attributes ?? {};
  if (entity.domain === "climate") {
    const temperature = attrs.temperature;
    const current = attrs.current_temperature;
    const mode = attrs.hvac_mode;
    const parts = [entity.state];
    if (current != null) parts.push(`сейчас ${current}°`);
    if (temperature != null) parts.push(`цель ${temperature}°`);
    if (mode && String(mode) !== entity.state) parts.push(String(mode));
    return parts.join(" · ");
  }
  return `${entity.state}${entity.unit ? ` ${entity.unit}` : ""}`;
}

export function HomeAssistantView({
  config,
  onOpenSettings,
}: {
  config: AppConfig;
  onOpenSettings: () => void;
}) {
  const ha = config.homeAssistant;
  const [overview, setOverview] = useState<HaOverview | null>(null);
  const [section, setSection] = useState<Section>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [camera, setCamera] = useState<{ entityId: string; url: string } | null>(null);
  const [climateValue, setClimateValue] = useState<Record<string, number>>({});
  const [realtime, setRealtime] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [areas, setAreas] = useState<import("../types").HaArea[]>([]);
  const [devices, setDevices] = useState<import("../types").HaDevice[]>([]);
  const [entityAreaIds, setEntityAreaIds] = useState<Record<string, string>>({});
  const realtimeKey = `${ha.enabled}|${ha.baseUrl}|${ha.token}`;

  const load = useCallback(async () => {
    if (!ha.enabled) return;
    setBusy("refresh");
    setError("");
    try {
      setOverview(await nexusApi.haOverview(ha));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось загрузить Home Assistant.");
    } finally {
      setBusy("");
    }
  }, [ha]);

  useEffect(() => {
    void load();
  }, [load]);

  const silentLoad = useCallback(async () => {
    if (!ha.enabled) return;
    try {
      setOverview(await nexusApi.haOverview(ha));
    } catch {
      // Keep the last good snapshot; the connection badge reports realtime state.
    }
  }, [ha]);

  useEffect(() => {
    if (!ha.enabled || !ha.baseUrl || !ha.token || realtime) return;
    const seconds = Math.max(15, ha.syncIntervalSecs || 60);
    const timer = window.setInterval(() => void silentLoad(), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [realtime, silentLoad, ha.enabled, ha.baseUrl, ha.token, ha.syncIntervalSecs]);

  useEffect(() => {
    if (!ha.enabled || !ha.token || !ha.baseUrl) return;
    let disposed = false;
    let unlistenRegistry: (() => void) | undefined;
    let unlistenStates: (() => void) | undefined;
    let unlistenConnection: (() => void) | undefined;
    const registration = Promise.all([
      listen<{ areas: import("../types").HaArea[]; devices: import("../types").HaDevice[]; entityAreaIds: Record<string, string> }>("ha-registry", (event) => {
        setAreas(event.payload.areas);
        setDevices(event.payload.devices);
        setEntityAreaIds(event.payload.entityAreaIds);
        void silentLoad();
      }),
      listen<{ entityId: string; state: string; attributes: Record<string, unknown> | null; lastChanged: string }>("ha-state-changed", (event) => {
        const update = event.payload;
        setOverview((current) => {
          if (!current) return current;
          const unit = typeof update.attributes?.unit_of_measurement === "string"
            ? update.attributes.unit_of_measurement
            : null;
          const found = current.entities.some((entity) => entity.entityId === update.entityId);
          if (found) {
            return {
              ...current,
              entities: current.entities.map((entity) => entity.entityId === update.entityId ? {
                ...entity,
                state: update.state,
                attributes: update.attributes,
                lastChanged: update.lastChanged,
                unit: unit ?? entity.unit,
              } : entity),
            };
          }
          // A new entity appeared after the registry snapshot; add it so the
          // dashboard does not require a manual reload/reconnect.
          const domain = update.entityId.split(".")[0] ?? "";
          const friendly = update.attributes?.friendly_name;
          const name = typeof friendly === "string" && friendly.trim()
            ? friendly.trim()
            : update.entityId.split(".").slice(1).join("_").replace(/_/g, " ");
          return {
            ...current,
            entities: [
              ...current.entities,
              {
                entityId: update.entityId,
                name,
                domain,
                state: update.state,
                unit,
                lastChanged: update.lastChanged,
                attributes: update.attributes,
              },
            ],
          };
        });
      }),
      listen<{ connected: boolean; error?: string }>("ha-connection", (event) => {
        setRealtime(event.payload.connected);
        setConnectionError(event.payload.connected ? "" : event.payload.error ?? "Нет live-соединения с Home Assistant.");
      }),
    ]).then(([registry, states, connection]) => {
      if (disposed) {
        registry(); states(); connection();
      } else {
        unlistenRegistry = registry;
        unlistenStates = states;
        unlistenConnection = connection;
      }
    });
    void registration;
    void nexusApi.haRealtimeStart(ha).catch((caught) => {
      if (!disposed) setConnectionError(caught instanceof Error ? caught.message : "Не удалось запустить realtime Home Assistant.");
    });
    return () => {
      disposed = true;
      unlistenRegistry?.();
      unlistenStates?.();
      unlistenConnection?.();
      setRealtime(false);
      void nexusApi.haRealtimeStop(ha.baseUrl).catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtimeKey]);

  useEffect(() => () => {
    if (camera) URL.revokeObjectURL(camera.url);
  }, [camera]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (overview?.entities ?? []).filter((entity) => {
      const matchesSection = section === "all" || sectionFor(entity.domain) === section;
      const matchesQuery = !needle || entity.name.toLowerCase().includes(needle) || entity.entityId.toLowerCase().includes(needle);
      return matchesSection && matchesQuery;
    });
  }, [overview, query, section]);

  const areaNames = useMemo(() => new Map(areas.map((area) => [area.areaId, area.name])), [areas]);
  const deviceAreaIds = useMemo(() => {
    const map = new Map<string, string>();
    for (const device of devices) {
      if (!device.areaId) continue;
      for (const entityId of device.entityIds) map.set(entityId, device.areaId);
    }
    return map;
  }, [devices]);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const byArea = useMemo(() => {
    const groups = new Map<string, HaEntity[]>();
    const unassigned: HaEntity[] = [];
    for (const entity of filtered) {
      const areaId = entityAreaIds[entity.entityId] ?? deviceAreaIds.get(entity.entityId);
      if (!areaId) { unassigned.push(entity); continue; }
      const list = groups.get(areaId) ?? [];
      list.push(entity);
      groups.set(areaId, list);
    }
    return [
      ...[...groups.entries()].map(([areaId, entities]) => ({ areaId, name: areaNames.get(areaId) ?? "Область", entities })),
      ...(unassigned.length ? [{ areaId: "__unassigned", name: "Без области", entities: unassigned }] : []),
    ];
  }, [filtered, entityAreaIds, deviceAreaIds, areaNames]);

  async function call(entity: HaEntity, service: string, data: Record<string, unknown> | null = null) {
    const guarded = ha.confirmDangerous;
    const prompt = entity.domain === "climate"
      ? `Изменить режим климата «${entity.name}»?`
      : `Выполнить ${service} для «${entity.name}» (${entity.entityId})?`;
    if (guarded && !window.confirm(prompt)) return;
    setBusy(entity.entityId);
    setError("");
    setNotice("");
    try {
      await nexusApi.haCallService(ha, entity.domain, service, entity.entityId, data, guarded);
      setNotice(`Home Assistant подтвердил ${service} для «${entity.name}».`);
      if (!realtime) setOverview(await nexusApi.haOverview(ha));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Home Assistant не подтвердил действие.");
    } finally {
      setBusy("");
    }
  }

  async function showCamera(entity: HaEntity) {
    setBusy(entity.entityId);
    setError("");
    try {
      const bytes = await nexusApi.haCameraImage(ha, entity.entityId);
      if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("Снимок камеры пустой или превышает лимит.");
      const previous = camera;
      const blob = new Blob([bytes], { type: "image/jpeg" });
      const url = URL.createObjectURL(blob);
      setCamera({ entityId: entity.entityId, url });
      if (previous) URL.revokeObjectURL(previous.url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось загрузить снимок камеры.");
    } finally {
      setBusy("");
    }
  }

  async function openFullHa() {
    try {
      await nexusApi.openAllowedTarget("url", ha.baseUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось открыть Home Assistant.");
    }
  }

  function controls(entity: HaEntity) {
    const disabled = busy !== "";
    if (entity.domain === "light" || ["switch", "fan", "input_boolean"].includes(entity.domain)) {
      return (
        <button type="button" className="icon-btn" title={entity.state === "on" ? "Выключить" : "Включить"}
          aria-label={`${entity.state === "on" ? "Выключить" : "Включить"} ${entity.name}`} disabled={disabled}
          onClick={() => void call(entity, entity.state === "on" ? "turn_off" : "turn_on")}>
          <LightIcon width={17} height={17} />
        </button>
      );
    }
    if (entity.domain === "climate") {
      const temperature = climateValue[entity.entityId] ?? Number(entity.attributes?.temperature ?? entity.attributes?.current_temperature ?? 21);
      return (
        <div className="ha-climate-controls">
          <input aria-label={`Целевая температура ${entity.name}`} type="number" min={5} max={35} step={0.5}
            value={temperature} onChange={(event) => setClimateValue((all) => ({ ...all, [entity.entityId]: Number(event.target.value) }))} />
          <button type="button" className="btn btn-secondary btn-sm" disabled={disabled || temperature < 5 || temperature > 35}
            onClick={() => void call(entity, "set_temperature", { temperature })}>Задать</button>
          <button type="button" className="icon-btn" title="Выключить климат" aria-label={`Выключить климат ${entity.name}`}
            disabled={disabled} onClick={() => void call(entity, "set_hvac_mode", { hvac_mode: "off" })}>Off</button>
        </div>
      );
    }
    if (entity.domain === "automation") {
      const service = entity.state === "on" ? "turn_off" : "turn_on";
      return <button type="button" className="btn btn-secondary btn-sm" disabled={disabled}
        onClick={() => void call(entity, service)}>{entity.state === "on" ? "Отключить" : "Включить"}</button>;
    }
    if (entity.domain === "scene" || entity.domain === "script") {
      return <button type="button" className="btn btn-secondary btn-sm" disabled={disabled}
        onClick={() => void call(entity, "turn_on")}>Запустить</button>;
    }
    if (entity.domain === "camera") {
      return <button type="button" className="icon-btn" title="Загрузить текущий снимок" aria-label={`Показать камеру ${entity.name}`}
        disabled={disabled} onClick={() => void showCamera(entity)}><CameraIcon width={17} height={17} /></button>;
    }
    return null;
  }

  function primaryAction(entity: HaEntity) {
    if (busy !== "" || entity.state === "unavailable") return;
    if (["light", "switch", "fan", "input_boolean"].includes(entity.domain)) {
      void call(entity, entity.state === "on" ? "turn_off" : "turn_on");
      return;
    }
    if (entity.domain === "automation") {
      void call(entity, entity.state === "on" ? "turn_off" : "turn_on");
      return;
    }
    if (entity.domain === "scene" || entity.domain === "script") {
      void call(entity, "turn_on");
      return;
    }
    if (entity.domain === "camera") void showCamera(entity);
  }

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>, entity: HaEntity) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Escape") {
      event.currentTarget.blur();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      primaryAction(entity);
      return;
    }
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const order = byArea.flatMap((area) => area.entities);
    const index = order.findIndex((item) => item.entityId === entity.entityId);
    if (index < 0) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const target = order[(index + delta + order.length) % order.length];
    cardRefs.current.get(target.entityId)?.focus();
  }

  if (!ha.enabled || !ha.baseUrl || !ha.token) {
    return (
      <section className="view ha-view">
        <header className="view-header"><div><h1>Дом</h1><p className="muted">Home Assistant</p></div></header>
        <div className="ha-empty-state">
          <HomeIcon width={30} height={30} />
          <h2>Подключите Home Assistant</h2>
          <p className="muted">Укажите URL и долгосрочный токен в настройках интеграции.</p>
          <button type="button" className="btn btn-primary" onClick={onOpenSettings}><SettingsIcon width={16} height={16} /> Настроить подключение</button>
        </div>
      </section>
    );
  }

  return (
    <section className="view ha-view">
      <header className="view-header ha-view-header">
        <div>
          <h1>{overview?.locationName || "Дом"}</h1>
          <p className="muted">Home Assistant · {overview ? `${overview.entities.length} сущностей` : "Загрузка состояния"}</p>
        </div>
        <div className="header-actions">
          <span title={connectionError || undefined} className={`badge ${error && !overview ? "badge-warning" : realtime ? "badge-success" : overview ? "badge-muted" : "badge-warning"}`}>
            <span className="badge-dot" />{error && !overview ? "нет связи" : realtime ? "live" : overview ? "REST fallback" : "подключение"}
          </span>
          <button type="button" className="icon-btn" title="Обновить данные" aria-label="Обновить данные" disabled={busy !== ""} onClick={() => void load()}><RefreshIcon width={17} height={17} /></button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void openFullHa()}><ExternalIcon width={15} height={15} /> Полный интерфейс</button>
          <button type="button" className="icon-btn" title="Настройки Home Assistant" aria-label="Настройки Home Assistant" onClick={onOpenSettings}><SettingsIcon width={17} height={17} /></button>
        </div>
      </header>

      {(error || notice) && <div className={`feedback ${error ? "error" : "success"}`} role={error ? "alert" : "status"}>
        {error ? <AlertIcon width={17} height={17} /> : <CheckIcon width={17} height={17} />}<p>{error || notice}</p>
      </div>}

      <div className="ha-toolbar">
        <div className="ha-sections" role="tablist" aria-label="Категории Home Assistant">
          {SECTIONS.map((item) => <button key={item.id} type="button" role="tab" aria-selected={section === item.id}
            className={`ha-section-tab${section === item.id ? " active" : ""}`} onClick={() => setSection(item.id)}>{item.label}</button>)}
        </div>
        <input className="ha-search" aria-label="Поиск сущностей" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск устройств и сущностей" />
      </div>

      {section === "camera" && camera && <div className="ha-camera-view">
        <div className="ha-camera-title"><strong>{overview?.entities.find((entity) => entity.entityId === camera.entityId)?.name ?? camera.entityId}</strong>
          <button type="button" className="icon-btn" title="Закрыть снимок" aria-label="Закрыть снимок" onClick={() => { URL.revokeObjectURL(camera.url); setCamera(null); }}>×</button></div>
        <img src={camera.url} alt={`Снимок ${camera.entityId}`} />
      </div>}

      {!overview && !error && <div className="ha-loading"><span className="mini-spinner" /> Получаем реальные данные Home Assistant…</div>}
      {overview && filtered.length === 0 && <div className="ha-empty-state compact"><HomeIcon width={24} height={24} /><p>В этой категории ничего не найдено.</p></div>}
      {overview && filtered.length > 0 && <div className="ha-area-groups">
        {byArea.map((area) => <section className="ha-area-group" key={area.areaId}>
          {!(byArea.length === 1 && area.areaId === "__unassigned") && <header><strong>{area.name}</strong><span className="muted small">{area.entities.length} сущностей</span></header>}
          <div className="ha-entity-grid">{area.entities.map((entity) => <article
            key={entity.entityId}
            ref={(node) => { if (node) cardRefs.current.set(entity.entityId, node); else cardRefs.current.delete(entity.entityId); }}
            tabIndex={0}
            aria-label={`${entity.name}, ${displayState(entity)}. Стрелки — переход, Enter — действие.`}
            onKeyDown={(event) => onCardKeyDown(event, entity)}
            className={`ha-entity${entity.state === "unavailable" ? " unavailable" : ""}`}>
            <div className="ha-entity-icon">{entity.domain === "light" ? <LightIcon /> : entity.domain === "climate" ? <ThermometerIcon /> : entity.domain === "camera" ? <CameraIcon /> : <HomeIcon />}</div>
            <div className="ha-entity-copy"><strong title={entity.name}>{entity.name}</strong><span className="muted small">{entity.entityId}</span>
              <span className="ha-entity-state">{displayState(entity)}</span></div>
            <div className="ha-entity-control">{controls(entity)}</div>
          </article>)}</div>
        </section>)}
      </div>}

      {section === "all" && devices.length > 0 && <section className="ha-device-section">
        <header><strong>Устройства</strong><span className="muted small">{devices.length}</span></header>
        <div className="ha-device-list">{devices.map((device) => <div className="ha-device-row" key={device.deviceId}>
          <div><strong>{device.name}</strong><span className="muted small">{[device.manufacturer, device.model].filter(Boolean).join(" · ")}</span></div>
          <span className="muted small">{device.areaId ? areaNames.get(device.areaId) ?? "Область" : "Без области"} · {device.entityIds.length} сущностей</span>
        </div>)}</div>
      </section>}
      {overview && devices.length === 0 && <p className="ha-source-note">WebSocket registry недоступен. Показаны REST-сущности; realtime подключение будет обозначено отдельно.</p>}
    </section>
  );
}
