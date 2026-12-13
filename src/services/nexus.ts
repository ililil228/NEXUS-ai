import { invoke } from "@tauri-apps/api/core";
import type {
  AddMcpServerInput,
  AppConfig,
  AppInfo,
  AppSettings,
  Character,
  ChatMessage,
  ChatReply,
  ChatSession,
  ConnectionTestResult,
  CoreCapability,
  CoreClientStatus,
  CoreStatus,
  DependencyStatus,
  DownloadResult,
  ExtensionInfo,
  ImportResult,
  HaEntity,
  HaOverview,
  HaServiceInfo,
  InstalledApp,
  HaTestResult,
  HomeAssistantConfig,
  McpServer,
  McpStatus,
  McpToolResult,
  MemoryFile,
  MemorySnapshot,
  StoredMessage,
  SttConfig,
  TtsAudio,
  TtsConfig,
  Workflow,
  WorkflowStepResult,
} from "../types";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (typeof error === "string" && error.trim()) return new Error(error);
  return new Error("Неизвестная ошибка приложения.");
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error(
      "NEXUS запущен вне Tauri. Откройте приложение через `npm run tauri:dev` или собранный NEXUS.exe.",
    );
  }
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw normalizeError(error);
  }
}

export const nexusApi = {
  configureWidgetWindow: (config: AppConfig["widget"]) =>
    call<void>("configure_widget_window", { config }),
  openAllowedTarget: (target: "url" | "opencode", value: string) =>
    call<void>("open_allowed_target", { target, value }),
  getSettings: () => call<AppSettings>("get_settings"),
  saveSettings: (settings: AppSettings) => call<AppSettings>("save_settings", { settings }),
  testConnection: (settings: AppSettings) =>
    call<ConnectionTestResult>("test_ai_connection", { settings }),
  listModels: (settings: AppSettings) => call<string[]>("list_ai_models", { settings }),
  listExtensions: () => call<ExtensionInfo[]>("list_extensions"),
  setExtensionEnabled: (id: string, enabled: boolean, allowIntegrations = false) =>
    call<ExtensionInfo>("set_extension_enabled", { id, enabled, allowIntegrations }),
  importNpack: (path: string) => call<ImportResult>("import_npack", { path }),
  importNpackData: (fileName: string, data: number[]) =>
    call<ImportResult>("import_npack_data", { fileName, data }),
  uninstallExtension: (id: string) => call<void>("uninstall_extension", { id }),
  rollbackExtension: (id: string) => call<ExtensionInfo>("rollback_extension", { id }),
  sendMessage: (messages: ChatMessage[], characterId: string) =>
    call<ChatReply>("send_chat_message", { messages, characterId }),
  streamMessage: (messages: ChatMessage[], characterId: string, streamId: string) =>
    call<ChatReply>("stream_chat_message", { messages, characterId, streamId }),
  cancelStream: (streamId: string) =>
    call<boolean>("cancel_chat_stream", { streamId }),
  getConfig: () => call<AppConfig>("get_config"),
  saveConfig: (config: AppConfig) => call<AppConfig>("save_config", { config }),
  upsertCharacter: (character: Character) =>
    call<AppConfig>("upsert_character", { character }),
  deleteCharacter: (id: string) => call<AppConfig>("delete_character", { id }),
  setActiveCharacter: (id: string) =>
    call<AppConfig>("set_active_character", { id }),
  getChatHistory: (characterId: string) =>
    call<StoredMessage[]>("get_chat_history", { characterId }),
  saveChatHistory: (characterId: string, messages: StoredMessage[]) =>
    call<void>("save_chat_history", { characterId, messages }),
  clearChatHistory: (characterId: string) =>
    call<void>("clear_chat_history", { characterId }),
  listChats: (characterId: string) =>
    call<ChatSession[]>("list_chats", { characterId }),
  createChat: (characterId: string, title: string) =>
    call<ChatSession>("create_chat", { characterId, title }),
  deleteChat: (chatId: string) => call<void>("delete_chat", { chatId }),
  renameChat: (chatId: string, title: string) =>
    call<void>("rename_chat", { chatId, title }),
  saveChatMessages: (chatId: string, messages: StoredMessage[]) =>
    call<void>("save_chat_messages", { chatId, messages }),
  scanInstalledApps: () => call<InstalledApp[]>("scan_installed_apps"),
  openInstalledApp: (path: string, args: string[] = []) =>
    call<void>("open_installed_app", { path, args }),
  openMusic: (target: string) => call<void>("open_music", { target }),
  listDependencies: () => call<DependencyStatus[]>("list_dependencies"),
  downloadDependency: (id: string) =>
    call<DependencyStatus>("download_dependency", { id }),
  cancelDependency: (id: string, removePartial: boolean) =>
    call<void>("cancel_dependency", { id, removePartial }),
  removeDependency: (id: string) => call<void>("remove_dependency", { id }),
  revealDependency: (id: string) => call<void>("reveal_dependency", { id }),
  getMemory: () => call<MemorySnapshot>("get_memory"),
  saveMemoryFile: (name: string, content: string, expectedVersion: string) =>
    call<MemoryFile>("save_memory_file", { name, content, expectedVersion }),
  memoryBridgeHealth: () => call<string>("memory_bridge_health"),
  haTestConnection: (config: HomeAssistantConfig) =>
    call<HaTestResult>("ha_test_connection", { config }),
  haEntities: (config: HomeAssistantConfig) =>
    call<HaEntity[]>("ha_entities", { config }),
  haServices: (config: HomeAssistantConfig) =>
    call<string[]>("ha_services", { config }),
  haServiceInfo: (config: HomeAssistantConfig) =>
    call<HaServiceInfo[]>("ha_service_info", { config }),
  haOverview: (config: HomeAssistantConfig) =>
    call<HaOverview>("ha_overview", { config }),
  haRealtimeStart: (config: HomeAssistantConfig) =>
    call<void>("ha_realtime_start", { config }),
  haRealtimeStop: (baseUrl: string) =>
    call<void>("ha_realtime_stop", { baseUrl }),
  haCameraImage: async (config: HomeAssistantConfig, entityId: string) => {
    const bytes = await call<number[]>("ha_camera_image", { config, entityId });
    return new Uint8Array(bytes);
  },
  haCallService: (
    config: HomeAssistantConfig,
    domain: string,
    service: string,
    entityId: string,
    data: Record<string, unknown> | null,
    confirmed: boolean,
  ) =>
    call<unknown>("ha_call_service", {
      config,
      domain,
      service,
      entityId,
      data,
      confirmed,
    }),
  ttsSynthesize: (config: TtsConfig, text: string) =>
    call<TtsAudio>("tts_synthesize", { config, text }),
  sttTranscribe: (config: SttConfig, audioBase64: string, filename: string) =>
    call<string>("stt_transcribe", { config, audioBase64, filename }),
  listMcpServers: () => call<McpServer[]>("list_mcp_servers"),
  addMcpServer: (input: AddMcpServerInput) =>
    call<McpServer>("add_mcp_server", { input }),
  updateMcpServer: (input: AddMcpServerInput) =>
    call<McpServer>("update_mcp_server", { input }),
  removeMcpServer: (id: string) => call<void>("remove_mcp_server", { id }),
  setMcpServerEnabled: (id: string, enabled: boolean) =>
    call<McpServer>("set_mcp_server_enabled", { id, enabled }),
  mcpConnect: (id: string) => call<McpStatus>("mcp_connect", { id }),
  mcpDisconnect: (id: string) => call<McpStatus>("mcp_disconnect", { id }),
  mcpStatus: (id: string) => call<McpStatus | null>("mcp_status", { id }),
  mcpCallTool: (
    id: string,
    tool: string,
    args: Record<string, unknown>,
    confirmed: boolean,
  ) =>
    call<McpToolResult>("mcp_call_tool", {
      id,
      tool,
      arguments: args,
      confirmed,
    }),
  getAppInfo: () => call<AppInfo>("get_app_info"),
  coreStatus: () => call<CoreStatus>("core_status"),
  coreStart: () => call<CoreStatus>("core_start"),
  coreStop: () => call<CoreStatus>("core_stop"),
  coreRefreshCapabilities: () => call<CoreCapability[]>("core_refresh_capabilities"),
  coreCapabilities: () => call<CoreCapability[]>("core_capabilities"),
  coreSyncAi: () => call<void>("core_sync_ai"),
  corePairingCode: () => call<string>("core_pairing_code"),
  coreRevokeDevice: (id: string) => call<void>("core_revoke_device", { id }),
  coreImportMemory: () => call<number>("core_import_memory"),
  coreClientStatus: () => call<CoreClientStatus>("core_client_status"),
  coreClientApplyMode: (mode: "local" | "connected", url: string) =>
    call<CoreClientStatus>("core_client_apply_mode", { mode, url }),
  coreClientPair: (url: string, code: string, name: string) =>
    call<CoreClientStatus>("core_client_pair", { url, code, name }),
  coreClientConnect: (url: string) =>
    call<CoreClientStatus>("core_client_connect", { url }),
  coreClientRetry: (url: string) =>
    call<CoreClientStatus>("core_client_retry", { url }),
  coreClientDisconnect: () => call<CoreClientStatus>("core_client_disconnect"),
  coreClientSync: () => call<CoreClientStatus>("core_client_sync"),
  coreClientResolveConflict: (id: string, detectedAt: number, choice: "local" | "server") =>
    call<CoreClientStatus>("core_client_resolve_conflict", { id, detectedAt, choice }),
  runWorkflow: (workflow: Workflow, confirmed: boolean, runId: string) =>
    call<WorkflowStepResult[]>("run_workflow", { workflow, confirmed, runId }),
  cancelWorkflow: (runId: string) => call<boolean>("cancel_workflow", { runId }),
  downloadFile: (id: string, url: string, fileName?: string) =>
    call<DownloadResult>("download_file", { id, url, fileName }),
  revealDownload: (path: string) => call<void>("reveal_download", { path }),
};
