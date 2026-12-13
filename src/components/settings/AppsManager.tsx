import { useEffect, useMemo, useState } from "react";
import type { InstalledApp } from "../../types";
import { nexusApi } from "../../services/nexus";
import { AlertIcon, PlayIcon, RefreshIcon } from "../Icons";

export function AppsManager() {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [launching, setLaunching] = useState<string | null>(null);
  const [musicTarget, setMusicTarget] = useState("");
  const [musicBusy, setMusicBusy] = useState(false);
  const [musicMessage, setMusicMessage] = useState("");

  async function scan() {
    setLoading(true);
    setError("");
    try {
      setApps(await nexusApi.scanInstalledApps());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось прочитать список программ.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void scan();
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return apps;
    return apps.filter(
      (app) =>
        app.name.toLowerCase().includes(needle) || app.source.toLowerCase().includes(needle),
    );
  }, [apps, query]);

  async function launch(app: InstalledApp) {
    if (!window.confirm(`Запустить «${app.name}»?`)) return;
    setLaunching(app.id);
    setError("");
    try {
      await nexusApi.openInstalledApp(app.path);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Не удалось запустить программу.");
    } finally {
      setLaunching(null);
    }
  }

  async function playMusic() {
    const target = musicTarget.trim();
    if (!target) {
      setMusicMessage("Вставьте ссылку на плейлист, URI или путь к аудиофайлу.");
      return;
    }
    if (!window.confirm("Открыть музыку на этом компьютере?")) return;
    setMusicBusy(true);
    setMusicMessage("");
    try {
      await nexusApi.openMusic(target);
      setMusicMessage("Команда отправлена приложению или браузеру по умолчанию.");
    } catch (caught) {
      setMusicMessage(caught instanceof Error ? caught.message : "Не удалось включить музыку.");
    } finally {
      setMusicBusy(false);
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Музыка</h2>
            <p className="muted">
              Плейлист, ссылка или локальный файл. Поддерживаются Яндекс Музыка, Spotify-URI и
              аудиофайлы внутри папки пользователя.
            </p>
          </div>
          <PlayIcon width={22} height={22} />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="music-target">Что включить</label>
            <input
              id="music-target"
              value={musicTarget}
              onChange={(event) => setMusicTarget(event.target.value)}
              placeholder="https://music.yandex.ru/… / spotify:playlist:… / C:\Users\…\track.mp3"
              spellCheck={false}
            />
            <span className="field-hint">
              Ссылки открываются в браузере или приложении по умолчанию, без имитации управления.
            </span>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => void playMusic()} disabled={musicBusy}>
            <PlayIcon width={15} height={15} />
            {musicBusy ? "Открываем…" : "Включить"}
          </button>
        </div>
        {musicMessage && <p className="muted small">{musicMessage}</p>}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Программы на компьютере</h2>
            <p className="muted">
              Сканируются ярлыки меню «Пуск» и рабочего стола. Запуск проходит только по найденным
              путям и после подтверждения.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void scan()} disabled={loading}>
            <RefreshIcon width={15} height={15} />
            {loading ? "Сканирование…" : "Сканировать"}
          </button>
        </div>

        <div className="field">
          <label htmlFor="apps-search">Поиск</label>
          <input
            id="apps-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Например: музыка, steam, vlc, word"
            spellCheck={false}
          />
          <span className="field-hint">
            Найдено: {filtered.length} из {apps.length}
          </span>
        </div>

        {error && (
          <div className="feedback error" role="alert">
            <AlertIcon width={18} height={18} />
            <div>
              <p>{error}</p>
            </div>
          </div>
        )}

        {loading ? (
          <p className="muted">Читаем ярлыки приложений…</p>
        ) : filtered.length === 0 ? (
          <p className="muted">Ничего не найдено. Попробуйте другой запрос.</p>
        ) : (
          <ul className="app-list">
            {filtered.map((app) => (
              <li key={app.id}>
                <div className="app-main">
                  <strong>{app.name}</strong>
                  <span className="muted small">{app.source}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void launch(app)}
                  disabled={launching === app.id}
                >
                  <PlayIcon width={14} height={14} />
                  {launching === app.id ? "Запуск…" : "Открыть"}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="inline-notice notice-block">
          <div>
            <strong>Как это используется в сценариях</strong>
            <p>
              В узле «Открыть приложение» выберите «Найти на компьютере» и нажмите «Сканировать
              программы» — найденные ярлыки появятся в списке.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
