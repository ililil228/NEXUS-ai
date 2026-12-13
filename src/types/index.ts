export type ViewId = "chat" | "home" | "extensions" | "mcp" | "settings";

export type AiProviderId = "openai-compatible";

export interface AppSettings {
  provider: AiProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  temperature: number;
  topP: number;
  maxTokens: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatReply {
  content: string;
  model: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  modelCount: number | null;
}

export interface TtsConfig {
  enabled: boolean;
  autoSpeak: boolean;
  provider: "system" | "openai-compatible" | "fish-audio";
  baseUrl: string;
  apiKey: string;
  model: string;
  voice: string;
  speed: number;
  volume: number;
  language: string;
  emotion: string;
  emotionTags: boolean;
}

export interface WidgetConfig {
  enabled: boolean;
  alwaysOnTop: boolean;
  opacity: number;
  acrylic: boolean;
  width: number;
  height: number;
  mode: "talk" | "work";
  theme: string;
}

export interface WorkflowNode {
  id: string;
  kind: string;
  title: string;
  x: number;
  y: number;
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
}

export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowStepResult {
  nodeId: string;
  title: string;
  status: "ok" | "skipped" | "error";
  detail: string;
}

export interface DownloadResult {
  path: string;
  bytes: number;
}

export interface DownloadProgressEvent {
  id: string;
  received: number;
  total: number;
  percent: number;
}

export interface SttConfig {
  enabled: boolean;
  provider: "openai-compatible" | "whisper-local";
  baseUrl: string;
  apiKey: string;
  model: string;
  language: string;
  microphoneId: string;
  wakeWordEnabled: boolean;
  wakeWord: string;
  wakeWordEngine: "off" | "openwakeword" | "porcupine";
}

export interface VoiceConfig {
  tts: TtsConfig;
  stt: SttConfig;
}

export interface Character {
  id: string;
  name: string;
  systemPrompt: string;
  model: string;
  ttsProvider: string;
  ttsVoice: string;
  ttsSpeed: number;
  ttsVolume: number;
  autoSpeak: boolean;
  createdAt: number;
}

export type ExtensionDependency = string | { id: string; version?: string };

export interface ExtensionIntegration {
  id: string;
  name: string;
  type: string;
  transport?: string | null;
  command?: string | null;
  args?: string[];
  url?: string | null;
  executable?: string | null;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  packType: string;
  coreApi: string;
  minCoreVersion: string;
  permissions: string[];
  dependencies: ExtensionDependency[];
  entry?: string | null;
  integrations: ExtensionIntegration[];
  metadata?: unknown;
}

export interface ExtensionInfo {
  id: string;
  enabled: boolean;
  compatible: boolean;
  error: string | null;
  path: string;
  installedVersion: string;
  previousVersion: string | null;
  installedAt: number;
  mcpServers: string[];
  manifest: ExtensionManifest | null;
}

export interface ImportResult {
  info: ExtensionInfo;
  action: "installed" | "updated";
}

export interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

export interface HomeAssistantConfig {
  enabled: boolean;
  baseUrl: string;
  token: string;
  syncIntervalSecs: number;
  confirmDangerous: boolean;
}

export interface MemoryConfig {
  mode: "local" | "bridge";
  useInChat: boolean;
  bridgeUrl: string;
  bridgeToken: string;
  maxChars: number;
  userName: string;
  userTraits: string;
  userInterests: string;
}

export interface SyncConfig {
  enabled: boolean;
  provider: string;
  endpoint: string;
  intervalSecs: number;
}

export interface SecurityConfig {
  confirmTools: boolean;
  confirmHomeAssistant: boolean;
  redactLogs: boolean;
}

export interface ChatSession {
  id: string;
  characterId: string;
  title: string;
  messages: StoredMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface InstalledApp {
  id: string;
  name: string;
  path: string;
  source: string;
}

export interface DependencyStatus {
  id: string;
  title: string;
  category: string;
  hint: string;
  fileName: string;
  approximateBytes: number;
  installed: boolean;
  installedBytes: number;
  path: string;
  status: "notInstalled" | "partial" | "installed" | "error";
  partialBytes: number;
  lastError: string | null;
}

export interface DependencyProgressEvent {
  id: string;
  received: number;
  total: number;
  percent: number;
  speedBps: number;
  etaSecs: number;
}

export interface CoreConfig {
  enabled: boolean;
  mode: "local" | "connected";
  remoteUrl: string;
  syncIntervalSecs: number;
  bind: string;
  port: number;
}

export interface CoreSyncConflict {
  id: string;
  reason: string;
  serverVersion: number;
  server: CoreMemoryRecord;
  local: CoreMemoryRecord | null;
  detectedAt: number;
}

export interface CoreClientStatus {
  mode: "local" | "connected";
  remoteUrl: string;
  connected: boolean;
  tokenStored: boolean;
  pending: number;
  cursor: number;
  eventCursor: number;
  lastSyncAt: number;
  lastError: string | null;
  retryDelaySecs: number;
  conflicts: CoreSyncConflict[];
  remoteIdentity: CoreIdentity | null;
  deviceId: string;
}

export interface CoreIdentity {
  name: string;
  persona: string;
  rules: string[];
  version: number;
  updatedAt: number;
}

export interface CoreMemoryRecord {
  id: string;
  scope: string;
  kind: string;
  title: string;
  content: string;
  tags: string[];
  sourceDevice: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  seq: number;
}

export interface CoreDevice {
  id: string;
  name: string;
  kind: string;
  capabilities: string[];
  scopes: string[];
  createdAt: number;
  lastSeenAt: number;
  revoked: boolean;
}

export interface CoreTask {
  id: string;
  title: string;
  kind: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  input: unknown;
  result: unknown | null;
  error: string | null;
  deviceId: string;
  attempts: number;
  createdAt: number;
  updatedAt: number;
}

export interface CoreEvent {
  seq: number;
  kind: string;
  source: string;
  payload: unknown;
  createdAt: number;
}

export interface CoreCapability {
  id: string;
  name: string;
  kind: string;
  description: string;
  permissions: string[];
  available: boolean;
  source: string;
  metadata: unknown;
}

export interface CoreSnapshot {
  endpoint: string;
  apiVersion: string;
  identityVersion: number;
  memoryCount: number;
  deviceCount: number;
  activeDevices: number;
  taskCount: number;
  runningTasks: number;
  eventSeq: number;
  capabilityCount: number;
  aiConfigured: boolean;
  aiModel: string;
  pairingCode: string;
  startedAt: number;
  storePath: string;
  scopes: string[];
  dataDir: string;
  recentMemory: CoreMemoryRecord[];
  devices: CoreDevice[];
  tasks: CoreTask[];
  events: CoreEvent[];
}

export interface CoreStatus {
  running: boolean;
  error: string | null;
  snapshot: CoreSnapshot | null;
}

export interface AppConfig {
  widget: WidgetConfig;
  workflows: Workflow[];
  voice: VoiceConfig;
  homeAssistant: HomeAssistantConfig;
  memory: MemoryConfig;
  sync: SyncConfig;
  security: SecurityConfig;
  core: CoreConfig;
  characters: Character[];
  activeCharacterId: string;
  chatHistories: Record<string, StoredMessage[]>;
  chats: ChatSession[];
}

export type McpTransport = "stdio" | "http" | "sse";

export interface McpEnvVar {
  key: string;
  value: string;
}

export interface McpServer {
  id: string;
  name: string;
  transport: McpTransport;
  command: string | null;
  args: string[];
  url: string | null;
  env: McpEnvVar[];
  enabled: boolean;
  createdAt: number;
}

export interface AddMcpServerInput {
  id?: string;
  name: string;
  transport: McpTransport;
  command?: string;
  args?: string[];
  url?: string;
  env?: McpEnvVar[];
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: unknown;
  readOnly: boolean;
  destructive: boolean;
}

export interface McpStatus {
  id: string;
  connected: boolean;
  transport: string;
  tools: McpTool[];
  logs: string[];
  error: string | null;
}

export interface McpToolResult {
  text: string;
  isError: boolean;
  raw: unknown;
}

export interface MemoryFile {
  name: string;
  content: string;
  version: string;
  updatedAt: number;
}

export interface MemorySnapshot {
  files: MemoryFile[];
  mode: string;
  bridgeAvailable: boolean;
  error: string | null;
}

export interface HaEntity {
  entityId: string;
  name: string;
  domain: string;
  state: string;
  unit: string | null;
  lastChanged: string;
  attributes: Record<string, unknown> | null;
}

export interface HaTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

export interface HaServiceInfo {
  id: string;
  domain: string;
  service: string;
}

export interface HaArea {
  areaId: string;
  name: string;
}

export interface HaDevice {
  deviceId: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  areaId: string | null;
  entityIds: string[];
}

export interface HaOverview {
  message: string;
  locationName: string | null;
  entities: HaEntity[];
  areas: HaArea[];
  devices: HaDevice[];
  services: HaServiceInfo[];
}

export interface HaRegistrySnapshot {
  areas: HaArea[];
  devices: HaDevice[];
  entityAreaIds: Record<string, string>;
}

export interface HaStateChanged {
  entityId: string;
  state: string;
  attributes: Record<string, unknown> | null;
  lastChanged: string;
}

export interface HaRealtimeStatus {
  connected: boolean;
  error?: string;
}

export interface TtsAudio {
  mime: string;
  base64: string;
  bytes: number;
}

export interface AppInfo {
  version: string;
  platform: string;
  mcpImplemented: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: "openai-compatible",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-4o-mini",
  systemPrompt: "",
  temperature: 0.7,
  topP: 1,
  maxTokens: 0,
};

export interface ProviderOption {
  id: AiProviderId;
  label: string;
  hint: string;
}

export const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    id: "openai-compatible",
    label: "OpenAI-совместимый",
    hint: "OpenAI, OpenRouter, Ollama, LM Studio, vLLM и другие API с эндпоинтом /chat/completions",
  },
];

export const MEMORY_FILE_META: Record<string, { title: string; hint: string }> = {
  "chat_summaries.md": {
    title: "Выжимки диалогов",
    hint: "Решения, задачи, этапы работы. Без полных переписок.",
  },
  "communication_profile.md": {
    title: "Профиль общения",
    hint: "Стиль, подробность, предпочтения и правила поведения ИИ.",
  },
  "knowledge_projects.md": {
    title: "Знания и проекты",
    hint: "Технологии, проекты, архитектура, оборудование, планы. Без секретов.",
  },
};
