import { create } from "zustand";
import {
  addHost,
  getActiveLogSession,
  getDashboardStats,
  getHostDetail,
  getLiveLogLines,
  getMonitorSettings,
  getNotes,
  getSubnetConfigs,
  listHosts,
  removeHost,
  saveNotes,
  saveSubnetConfigs,
  startAll,
  startHost,
  stopAll,
  stopHost,
  updateHost,
  updateMonitorSettings,
} from "@/lib/api";
import { getVisualStatus } from "@/lib/format";
import type {
  DashboardStats,
  Host,
  HostDetail,
  HostFilter,
  HostUpdateEvent,
  LogSessionInfo,
  MonitorSettings,
  NoteItem,
  NotificationItem,
  SessionLogLine,
  SubnetConfig,
} from "@/lib/types";
import { getDepartmentForAddress } from "@/lib/subnet";

export type ThemeMode = "dark" | "light";

interface PingatarStore {
  hosts: Host[];
  dashboard: DashboardStats;
  monitorSettings: MonitorSettings;
  subnetConfigs: SubnetConfig[];
  notes: NoteItem[];
  notifications: NotificationItem[];
  liveLogs: SessionLogLine[];
  activeLogSession: LogSessionInfo | null;
  selectedHostId: string | null;
  selectedHostDetail: HostDetail | null;
  searchQuery: string;
  statusFilter: HostFilter;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  message: string | null;
  theme: ThemeMode;
  initialize: () => Promise<void>;
  refreshHosts: () => Promise<void>;
  refreshMonitorSettings: () => Promise<void>;
  refreshSubnetConfigs: () => Promise<void>;
  saveSubnetConfigs: (configs: SubnetConfig[]) => Promise<void>;
  refreshNotes: () => Promise<void>;
  saveNotes: (notes: NoteItem[]) => Promise<void>;
  refreshLiveLogs: () => Promise<void>;
  saveMonitorSettings: (settings: MonitorSettings) => Promise<void>;
  loadHostDetail: (hostId: string) => Promise<void>;
  addHost: (label: string, address: string) => Promise<void>;
  updateHost: (hostId: string, label: string, address: string) => Promise<void>;
  removeHost: (hostId: string) => Promise<void>;
  startHost: (hostId: string) => Promise<void>;
  stopHost: (hostId: string) => Promise<void>;
  startAll: () => Promise<void>;
  stopAll: () => Promise<void>;
  applyHostUpdate: (payload: HostUpdateEvent) => void;
  applyLiveLogLine: (line: SessionLogLine) => void;
  markNotificationAsRead: (id: string) => void;
  clearNotifications: () => void;
  setSearchQuery: (query: string) => void;
  setStatusFilter: (filter: HostFilter) => void;
  setSelectedHost: (hostId: string | null) => void;
  setTheme: (theme: ThemeMode) => void;
  setMessage: (message: string | null) => void;
  clearMessage: () => void;
}

type StoreSetter = (
  partial:
    | Partial<PingatarStore>
    | ((state: PingatarStore) => Partial<PingatarStore>),
) => void;

type StoreGetter = () => PingatarStore;

const emptyDashboard: DashboardStats = {
  totalHosts: 0,
  onlineCount: 0,
  averageLatencyMs: 0,
  activeAlarms: 0,
  offlineCount: 0,
  highLatencyCount: 0,
};

function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") {
    return "dark";
  }

  const saved = window.localStorage.getItem("pingatar-theme");
  if (saved === "light" || saved === "dark") {
    return saved;
  }

  return "dark";
}

function applyTheme(theme: ThemeMode): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem("pingatar-theme", theme);
  }
}

function deriveDashboardFromHosts(hosts: Host[]): DashboardStats {
  const totalHosts = hosts.length;
  const onlineHosts = hosts.filter((host: Host) => host.lastStatus === "online");
  const onlineCount = onlineHosts.length;
  const offlineCount = hosts.filter((host: Host) => {
    const status = getVisualStatus(host);
    return status === "offline" || status === "unknown";
  }).length;
  const highLatencyCount = hosts.filter(
    (host: Host) => getVisualStatus(host) === "high-latency",
  ).length;

  const averageLatencyMs =
    onlineCount === 0
      ? 0
      : onlineHosts.reduce(
          (accumulator: number, host: Host) => accumulator + (host.lastLatencyMs ?? 0),
          0,
        ) / onlineCount;

  return {
    totalHosts,
    onlineCount,
    averageLatencyMs,
    activeAlarms: offlineCount + highLatencyCount,
    offlineCount,
    highLatencyCount,
  };
}

const initialTheme = readInitialTheme();
applyTheme(initialTheme);
const LIVE_LOG_LIMIT = 20;
const defaultMonitorSettings: MonitorSettings = {
  pingIntervalSecs: 2,
  payloadSizeBytes: 56,
};

function createNotificationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const usePingatarStore = create<PingatarStore>((set: StoreSetter, get: StoreGetter) => ({
  hosts: [],
  dashboard: emptyDashboard,
  monitorSettings: defaultMonitorSettings,
  subnetConfigs: [],
  notes: [],
  notifications: [],
  liveLogs: [],
  activeLogSession: null,
  selectedHostId: null,
  selectedHostDetail: null,
  searchQuery: "",
  statusFilter: "all",
  isLoading: true,
  isMutating: false,
  error: null,
  message: null,
  theme: initialTheme,

  initialize: async (): Promise<void> => {
    set({ isLoading: true, error: null });

    try {
      const [
        hosts,
        dashboard,
        liveLogs,
        activeLogSession,
        monitorSettings,
        subnetConfigs,
        notes,
      ] = await Promise.all([
        listHosts(),
        getDashboardStats(),
        getLiveLogLines(LIVE_LOG_LIMIT),
        getActiveLogSession(),
        getMonitorSettings(),
        getSubnetConfigs(),
        getNotes(),
      ]);

      set({
        hosts,
        dashboard,
        monitorSettings,
        subnetConfigs,
        notes,
        liveLogs,
        activeLogSession,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false, error: String(error) });
    }
  },

  refreshHosts: async (): Promise<void> => {
    try {
      const hosts = await listHosts();
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
      });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  refreshMonitorSettings: async (): Promise<void> => {
    try {
      const monitorSettings = await getMonitorSettings();
      set({ monitorSettings });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  refreshSubnetConfigs: async (): Promise<void> => {
    try {
      const subnetConfigs = await getSubnetConfigs();
      set({ subnetConfigs });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  saveSubnetConfigs: async (configs: SubnetConfig[]): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const saved = await saveSubnetConfigs(configs);
      set({
        subnetConfigs: saved,
        isMutating: false,
        message: "Subnet konfig kaydedildi",
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  refreshNotes: async (): Promise<void> => {
    try {
      const notes = await getNotes();
      set({ notes });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  saveNotes: async (notes: NoteItem[]): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const saved = await saveNotes(notes);
      set({
        notes: saved,
        isMutating: false,
        message: "Notlar kaydedildi",
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  refreshLiveLogs: async (): Promise<void> => {
    try {
      const [liveLogs, activeLogSession] = await Promise.all([
        getLiveLogLines(LIVE_LOG_LIMIT),
        getActiveLogSession(),
      ]);

      set({ liveLogs, activeLogSession });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  saveMonitorSettings: async (settings: MonitorSettings): Promise<void> => {
    set({ isMutating: true, error: null });

    try {
      const updated = await updateMonitorSettings(settings);
      set({
        monitorSettings: updated,
        isMutating: false,
        message: "Ping ayarlari kaydedildi",
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  loadHostDetail: async (hostId: string): Promise<void> => {
    set({ selectedHostId: hostId });
    try {
      const detail = await getHostDetail(hostId);
      set({ selectedHostDetail: detail, error: null });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  addHost: async (label: string, address: string): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const host = await addHost({ label, address });
      const hosts = [host, ...get().hosts].sort((left: Host, right: Host) =>
        left.label.localeCompare(right.label),
      );
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
        message: `Host eklendi: ${host.address}`,
      });
      await get().refreshLiveLogs();
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  updateHost: async (hostId: string, label: string, address: string): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const updated = await updateHost({ hostId, label, address });
      const hosts = get().hosts.map((host: Host) => (host.id === hostId ? updated : host));
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
        message: "Host guncellendi",
      });
      await get().refreshLiveLogs();
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  removeHost: async (hostId: string): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      await removeHost(hostId);
      const hosts = get().hosts.filter((host: Host) => host.id !== hostId);
      const selectedHostId = get().selectedHostId === hostId ? null : get().selectedHostId;
      const selectedHostDetail =
        get().selectedHostDetail?.host.id === hostId ? null : get().selectedHostDetail;

      set({
        hosts,
        selectedHostId,
        selectedHostDetail,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
        message: "Host silindi",
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  startHost: async (hostId: string): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const updated = await startHost(hostId);
      const hosts = get().hosts.map((host: Host) => (host.id === hostId ? updated : host));
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
      });
      await get().refreshLiveLogs();
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  stopHost: async (hostId: string): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const updated = await stopHost(hostId);
      const hosts = get().hosts.map((host: Host) => (host.id === hostId ? updated : host));
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  startAll: async (): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const hosts = await startAll();
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
        message: "Tum hostlar baslatildi",
      });
      await get().refreshLiveLogs();
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  stopAll: async (): Promise<void> => {
    set({ isMutating: true, error: null });
    try {
      const hosts = await stopAll();
      set({
        hosts,
        dashboard: deriveDashboardFromHosts(hosts),
        isMutating: false,
        message: "Tum hostlar durduruldu",
      });
    } catch (error) {
      set({ isMutating: false, error: String(error) });
    }
  },

  applyHostUpdate: (payload: HostUpdateEvent): void => {
    set((state: PingatarStore) => {
      const previousHost = state.hosts.find((host: Host) => host.id === payload.host.id);
      const hostExists = state.hosts.some((host: Host) => host.id === payload.host.id);
      const hosts = hostExists
        ? state.hosts.map((host: Host) => (host.id === payload.host.id ? payload.host : host))
        : [payload.host, ...state.hosts];

      const previousStatus = previousHost ? getVisualStatus(previousHost) : "unknown";
      const currentStatus = getVisualStatus(payload.host);
      const hasInterruption =
        (previousStatus === "online" || previousStatus === "high-latency") &&
        currentStatus === "offline";

      const department = getDepartmentForAddress(payload.host.address, state.subnetConfigs) ?? "Tanimsiz";
      const notifications = hasInterruption
        ? [
            {
              id: createNotificationId(),
              hostId: payload.host.id,
              hostLabel: payload.host.label,
              hostAddress: payload.host.address,
              message: `${payload.host.label} baglantisi kesildi (${department})`,
              createdAt: payload.log.timestamp,
              read: false,
            },
            ...state.notifications,
          ].slice(0, 300)
        : state.notifications;

      const selectedHostDetail =
        state.selectedHostDetail && state.selectedHostDetail.host.id === payload.host.id
          ? {
              ...state.selectedHostDetail,
              host: payload.host,
              recentLogs: [payload.log, ...state.selectedHostDetail.recentLogs].slice(0, 20),
            }
          : state.selectedHostDetail;

      return {
        hosts,
        notifications,
        selectedHostDetail,
        dashboard: deriveDashboardFromHosts(hosts),
      };
    });
  },

  applyLiveLogLine: (line: SessionLogLine): void => {
    set((state: PingatarStore) => {
      const sameSession =
        state.activeLogSession === null || state.activeLogSession.sessionId === line.sessionId;

      const liveLogs = sameSession ? [...state.liveLogs, line].slice(-LIVE_LOG_LIMIT) : [line];
      const activeLogSession =
        state.activeLogSession !== null && state.activeLogSession.sessionId === line.sessionId
          ? state.activeLogSession
          : {
              sessionId: line.sessionId,
              fileName: `session-${line.sessionId}.txt`,
              filePath: "",
              startedAt: line.timestamp,
            };

      return {
        liveLogs,
        activeLogSession,
      };
    });
  },

  markNotificationAsRead: (id: string): void => {
    set((state: PingatarStore) => ({
      notifications: state.notifications.map((item: NotificationItem) =>
        item.id === id ? { ...item, read: true } : item,
      ),
    }));
  },

  clearNotifications: (): void => set({ notifications: [] }),

  setSearchQuery: (searchQuery: string): void => set({ searchQuery }),

  setStatusFilter: (statusFilter: HostFilter): void => set({ statusFilter }),

  setSelectedHost: (selectedHostId: string | null): void => {
    if (selectedHostId === null) {
      set({ selectedHostId: null, selectedHostDetail: null });
      return;
    }
    set({ selectedHostId });
  },

  setTheme: (theme: ThemeMode): void => {
    applyTheme(theme);
    set({ theme });
  },

  setMessage: (message: string | null): void => set({ message }),

  clearMessage: (): void => set({ message: null }),
}));
