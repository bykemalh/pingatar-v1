import {
  Bell,
  Download,
  Eye,
  EyeOff,
  Filter,
  Info,
  Maximize2,
  Minimize2,
  PencilLine,
  ScrollText,
  Settings,
  Square,
  Sun,
  Moon,
  Upload,
  Play,
  Network,
  Notebook,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { HostDetailSheet } from "@/components/hosts/host-detail-sheet";
import { ExportDialog } from "@/components/modals/export-dialog";
import { FilterDialog } from "@/components/modals/filter-dialog";
import { ImportDialog } from "@/components/modals/import-dialog";
import { IpManagerDialog } from "@/components/modals/ip-manager-dialog";
import { LogsDialog } from "@/components/modals/logs-dialog";
import { NotesDialog } from "@/components/modals/notes-dialog";
import { NotificationsDialog } from "@/components/modals/notifications-dialog";
import { SubnetConfigDialog } from "@/components/modals/subnet-config-dialog";
import { HostsPage } from "@/components/pages/hosts-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAppBootstrap } from "@/hooks/use-app-bootstrap";
import { useSelectedHostDetail } from "@/hooks/use-selected-host-detail";
import { useTransientMessage } from "@/hooks/use-transient-message";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;
type ColumnSplit = 1 | 2 | 3 | 4;

function readInitialHeaderVisible(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  const saved = window.localStorage.getItem("pingatar-header-visible");

  if (saved === null) {
    const legacySaved = window.localStorage.getItem("pingatar-controls-visible");
    return legacySaved !== "false";
  }

  return saved !== "false";
}

function readInitialFullscreenState(): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  return document.fullscreenElement !== null;
}

function readInitialTableColumns(): ColumnSplit {
  if (typeof window === "undefined") {
    return 2;
  }

  const saved = window.localStorage.getItem("pingatar-table-columns");
  if (saved === "1") {
    return 1;
  }
  if (saved === "4") {
    return 4;
  }
  if (saved === "3") {
    return 3;
  }

  return 2;
}

export default function App(): React.JSX.Element {
  useAppBootstrap();
  useSelectedHostDetail();
  useTransientMessage();

  const isLoading = usePingatarStore((state: PingatarState) => state.isLoading);
  const isMutating = usePingatarStore((state: PingatarState) => state.isMutating);
  const error = usePingatarStore((state: PingatarState) => state.error);
  const message = usePingatarStore((state: PingatarState) => state.message);
  const searchQuery = usePingatarStore((state: PingatarState) => state.searchQuery);
  const statusFilter = usePingatarStore((state: PingatarState) => state.statusFilter);
  const liveLogs = usePingatarStore((state: PingatarState) => state.liveLogs);
  const activeLogSession = usePingatarStore((state: PingatarState) => state.activeLogSession);
  const monitorSettings = usePingatarStore((state: PingatarState) => state.monitorSettings);
  const subnetConfigs = usePingatarStore((state: PingatarState) => state.subnetConfigs);
  const notes = usePingatarStore((state: PingatarState) => state.notes);
  const notifications = usePingatarStore((state: PingatarState) => state.notifications);
  const theme = usePingatarStore((state: PingatarState) => state.theme);
  const selectedHostId = usePingatarStore((state: PingatarState) => state.selectedHostId);
  const selectedHostDetail = usePingatarStore((state: PingatarState) => state.selectedHostDetail);

  const startAll = usePingatarStore((state: PingatarState) => state.startAll);
  const stopAll = usePingatarStore((state: PingatarState) => state.stopAll);
  const refreshHosts = usePingatarStore((state: PingatarState) => state.refreshHosts);
  const refreshLiveLogs = usePingatarStore((state: PingatarState) => state.refreshLiveLogs);
  const saveMonitorSettings = usePingatarStore((state: PingatarState) => state.saveMonitorSettings);
  const saveSubnetConfigs = usePingatarStore((state: PingatarState) => state.saveSubnetConfigs);
  const saveNotes = usePingatarStore((state: PingatarState) => state.saveNotes);
  const setTheme = usePingatarStore((state: PingatarState) => state.setTheme);
  const setSelectedHost = usePingatarStore((state: PingatarState) => state.setSelectedHost);
  const setSearchQuery = usePingatarStore((state: PingatarState) => state.setSearchQuery);
  const setStatusFilter = usePingatarStore((state: PingatarState) => state.setStatusFilter);
  const setMessage = usePingatarStore((state: PingatarState) => state.setMessage);
  const markNotificationAsRead = usePingatarStore(
    (state: PingatarState) => state.markNotificationAsRead,
  );
  const clearNotifications = usePingatarStore((state: PingatarState) => state.clearNotifications);

  const [ipManagerOpen, setIpManagerOpen] = useState<boolean>(false);
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [logsOpen, setLogsOpen] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [aboutOpen, setAboutOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [subnetOpen, setSubnetOpen] = useState<boolean>(false);
  const [notesOpen, setNotesOpen] = useState<boolean>(false);
  const [headerVisible, setHeaderVisible] = useState<boolean>(readInitialHeaderVisible);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(readInitialFullscreenState);
  const [tableColumns, setTableColumns] = useState<ColumnSplit>(readInitialTableColumns);
  const [draftPingIntervalSecs, setDraftPingIntervalSecs] = useState<string>(
    monitorSettings.pingIntervalSecs.toString(),
  );
  const [draftPayloadSizeBytes, setDraftPayloadSizeBytes] = useState<string>(
    monitorSettings.payloadSizeBytes.toString(),
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("pingatar-header-visible", headerVisible ? "true" : "false");
    }
  }, [headerVisible]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("pingatar-table-columns", tableColumns.toString());
    }
  }, [tableColumns]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const handleFullscreenChange = (): void => {
      setIsFullscreen(document.fullscreenElement !== null);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (settingsOpen) {
      setDraftPingIntervalSecs(monitorSettings.pingIntervalSecs.toString());
      setDraftPayloadSizeBytes(monitorSettings.payloadSizeBytes.toString());
    }
  }, [settingsOpen, monitorSettings]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

  const toggleFullscreen = (): void => {
    if (typeof document === "undefined") {
      return;
    }

    if (document.fullscreenElement !== null) {
      void document.exitFullscreen();
      return;
    }

    void document.documentElement.requestFullscreen();
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {headerVisible ? (
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 px-4 py-4 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                className="bg-green-600 text-white hover:bg-green-500"
                disabled={isMutating}
                onClick={() => void startAll()}
              >
                <Play className="h-4 w-4" />
                Start
              </Button>

              <Button
                type="button"
                className="bg-red-600 text-white hover:bg-red-500"
                disabled={isMutating}
                onClick={() => void stopAll()}
              >
                <Square className="h-4 w-4" />
                Stop
              </Button>

              <Button type="button" variant="outline" onClick={() => setIpManagerOpen(true)}>
                <PencilLine className="h-4 w-4" />
                Edit IP
              </Button>

              <Button type="button" variant="outline" onClick={() => setFilterOpen(true)}>
                <Filter className="h-4 w-4" />
                Filtre
              </Button>

              <Button type="button" variant="outline" onClick={() => setLogsOpen(true)}>
                <ScrollText className="h-4 w-4" />
                Logs
              </Button>

              <Button type="button" variant="outline" onClick={() => setExportOpen(true)}>
                <Download className="h-4 w-4" />
                Export
              </Button>

              <Button type="button" variant="outline" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" />
                Import
              </Button>

              <Button type="button" variant="outline" onClick={() => setSubnetOpen(true)}>
                <Network className="h-4 w-4" />
                Subnet
              </Button>

              <Button type="button" variant="outline" onClick={() => setNotesOpen(true)}>
                <Notebook className="h-4 w-4" />
                Notlar
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Tam ekrandan cik" : "Tam ekran"}
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setHeaderVisible(false)}
                aria-label="Header gizle"
              >
                <EyeOff className="h-4 w-4" />
              </Button>

              <Button
                type="button"
                variant="outline"
                size="icon"
                className="relative"
                onClick={() => setNotificationsOpen(true)}
                aria-label="Bildirimler"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationCount > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                    {unreadNotificationCount}
                  </span>
                ) : null}
              </Button>

              <Button type="button" variant="outline" size="icon" onClick={() => setAboutOpen(true)}>
                <Info className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="icon" onClick={() => setSettingsOpen(true)}>
                <Settings className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {message ? <p className="mt-2 text-xs text-primary">{message}</p> : null}
        </header>
      ) : (
        <div className="fixed right-4 top-4 z-40 flex items-center gap-2 rounded-lg border border-border bg-card/95 p-2 shadow-lg backdrop-blur">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setHeaderVisible(true)}
            aria-label="Header goster"
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Tam ekrandan cik" : "Tam ekran"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      )}

      <main className="w-full p-4 lg:p-6">
        {isLoading ? (
          <Card>
            <CardContent className="flex h-40 items-center justify-center text-muted-foreground">
              PingATAR yukleniyor...
            </CardContent>
          </Card>
        ) : error ? (
          <Card>
            <CardContent className="py-6 text-sm text-red-500">{error}</CardContent>
          </Card>
        ) : (
          <HostsPage columnSplit={tableColumns} />
        )}
      </main>

      <HostDetailSheet
        detail={selectedHostDetail}
        open={selectedHostId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedHost(null);
          }
        }}
      />

      <IpManagerDialog
        open={ipManagerOpen}
        onOpenChange={(open) => {
          setIpManagerOpen(open);
          if (!open) {
            void refreshHosts();
          }
        }}
      />

      <FilterDialog
        open={filterOpen}
        onOpenChange={setFilterOpen}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        onApply={(query, filter) => {
          setSearchQuery(query);
          setStatusFilter(filter);
        }}
      />

      <LogsDialog
        open={logsOpen}
        onOpenChange={setLogsOpen}
        logs={liveLogs}
        activeSession={activeLogSession}
        onRefresh={refreshLiveLogs}
        isBusy={isMutating}
      />

      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} onMessage={setMessage} />

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onMessage={setMessage}
        onAfterImport={async () => {
          await refreshHosts();
          await refreshLiveLogs();
        }}
      />

      <SubnetConfigDialog
        open={subnetOpen}
        onOpenChange={setSubnetOpen}
        configs={subnetConfigs}
        isBusy={isMutating}
        onSave={saveSubnetConfigs}
      />

      <NotesDialog open={notesOpen} onOpenChange={setNotesOpen} notes={notes} isBusy={isMutating} onSave={saveNotes} />

      <NotificationsDialog
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        notifications={notifications}
        onMarkAsRead={markNotificationAsRead}
        onClear={clearNotifications}
      />

      <Dialog open={aboutOpen} onOpenChange={setAboutOpen} title="About" description="PingATAR">
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>PingATAR - Tauri v2 masaustu ping izleme uygulamasi</p>
          <p>Rust: tokio + surge-ping + rusqlite</p>
          <p>UI: React + TypeScript + shadcn/ui</p>
          <p>GitHub: https://github.com/bykemalh/pingatar</p>
        </div>
      </Dialog>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen} title="Ayarlar" description="Tema ve ping davranisi">
        <div className="space-y-4 text-sm text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3">
            <div>
              <p className="text-foreground">Tema</p>
              <p className="text-xs text-muted-foreground">Dark/Light gorunumunu degistirin</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
              Tema: {theme === "dark" ? "Koyu" : "Acik"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3">
            <div>
              <p className="text-foreground">Tablo Bolme</p>
              <p className="text-xs text-muted-foreground">Host tablosunu 1/2/3/4 kolon olarak gosterin</p>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-border bg-card/70 p-1">
              <Button
                type="button"
                size="sm"
                variant={tableColumns === 1 ? "default" : "ghost"}
                onClick={() => setTableColumns(1)}
              >
                1 Bolme
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tableColumns === 2 ? "default" : "ghost"}
                onClick={() => setTableColumns(2)}
              >
                2 Bolme
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tableColumns === 3 ? "default" : "ghost"}
                onClick={() => setTableColumns(3)}
              >
                3 Bolme
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tableColumns === 4 ? "default" : "ghost"}
                onClick={() => setTableColumns(4)}
              >
                4 Bolme
              </Button>
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Ping araligi (saniye)</label>
              <Input
                type="number"
                min={1}
                max={300}
                value={draftPingIntervalSecs}
                onChange={(event) => setDraftPingIntervalSecs(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Payload boyutu (byte)</label>
              <Input
                type="number"
                min={8}
                max={1400}
                value={draftPayloadSizeBytes}
                onChange={(event) => setDraftPayloadSizeBytes(event.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <Button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  const parsedInterval = Number.parseInt(draftPingIntervalSecs, 10);
                  const parsedPayload = Number.parseInt(draftPayloadSizeBytes, 10);

                  const pingIntervalSecs = Number.isFinite(parsedInterval)
                    ? parsedInterval
                    : monitorSettings.pingIntervalSecs;
                  const payloadSizeBytes = Number.isFinite(parsedPayload)
                    ? parsedPayload
                    : monitorSettings.payloadSizeBytes;

                  void (async () => {
                    await saveMonitorSettings({ pingIntervalSecs, payloadSizeBytes });
                    setSettingsOpen(false);
                  })();
                }}
              >
                Kaydet
              </Button>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
