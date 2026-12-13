import type { AppInfo, ViewId } from "../types";
import { ChatIcon, ExtensionsIcon, HomeIcon, PlugIcon, SettingsIcon } from "./Icons";

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  appInfo: AppInfo | null;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof ChatIcon }> = [
  { id: "chat", label: "Чат", icon: ChatIcon },
  { id: "home", label: "Дом", icon: HomeIcon },
  { id: "extensions", label: "Расширения", icon: ExtensionsIcon },
  { id: "mcp", label: "MCP", icon: PlugIcon },
  { id: "settings", label: "Настройки", icon: SettingsIcon },
];

export function Sidebar({ activeView, onNavigate, appInfo }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">N</div>
        <div className="brand-text">
          <strong>NEXUS</strong>
          <span>AI workspace</span>
        </div>
      </div>

      <nav className="nav" aria-label="Основная навигация">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-item${activeView === id ? " active" : ""}`}
            aria-current={activeView === id ? "page" : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="status-dot" aria-hidden="true" />
        <div>
          <span className="sidebar-version">
            v{appInfo?.version ?? "0.1.0"} · {appInfo?.platform ?? "Windows"}
          </span>
          <span className="sidebar-note">Локальный прототип</span>
        </div>
      </div>
    </aside>
  );
}
