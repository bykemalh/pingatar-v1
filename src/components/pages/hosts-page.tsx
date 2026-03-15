import { useMemo } from "react";
import type React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useHostFilter } from "@/hooks/use-host-filter";
import {
  formatDuration,
  formatLatency,
  formatPercentage,
  getVisualStatus,
  type VisualStatus,
} from "@/lib/format";
import { getDepartmentForAddress } from "@/lib/subnet";
import type { Host } from "@/lib/types";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;

const statusBadgeVariant: Record<VisualStatus, "success" | "warning" | "destructive" | "secondary"> = {
  online: "success",
  "high-latency": "warning",
  offline: "destructive",
  unknown: "secondary",
};

type ColumnSplit = 1 | 2 | 3 | 4;

interface HostsPageProps {
  columnSplit: ColumnSplit;
}

function chunkHosts(hosts: Host[], columns: ColumnSplit): Array<Array<Host | null>> {
  const rows: Array<Array<Host | null>> = [];

  for (let index = 0; index < hosts.length; index += columns) {
    const row: Array<Host | null> = hosts.slice(index, index + columns);

    while (row.length < columns) {
      row.push(null);
    }

    rows.push(row);
  }

  return rows;
}

function statusDotClass(status: VisualStatus): string {
  if (status === "online") {
    return "bg-green-500";
  }
  if (status === "high-latency") {
    return "bg-yellow-500";
  }
  if (status === "offline") {
    return "bg-red-500";
  }
  return "bg-muted-foreground";
}

export function HostsPage({ columnSplit }: HostsPageProps): React.JSX.Element {
  const hosts = usePingatarStore((state: PingatarState) => state.hosts);
  const subnetConfigs = usePingatarStore((state: PingatarState) => state.subnetConfigs);
  const searchQuery = usePingatarStore((state: PingatarState) => state.searchQuery);
  const statusFilter = usePingatarStore((state: PingatarState) => state.statusFilter);
  const loadHostDetail = usePingatarStore((state: PingatarState) => state.loadHostDetail);

  const filteredHosts = useHostFilter(hosts, searchQuery, statusFilter, (host: Host) => {
    const department = getDepartmentForAddress(host.address, subnetConfigs);
    return department ? [department] : [];
  });

  const summary = useMemo(() => {
    const online = hosts.filter((host: Host) => getVisualStatus(host) === "online").length;
    const offline = hosts.filter((host: Host) => getVisualStatus(host) === "offline").length;

    return {
      total: hosts.length,
      shown: filteredHosts.length,
      online,
      offline,
    };
  }, [hosts, filteredHosts]);

  const hostRows = useMemo(
    () => chunkHosts(filteredHosts, columnSplit),
    [filteredHosts, columnSplit],
  );

  return (
    <section className="w-full space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Host Table</CardTitle>
          <p className="text-xs text-muted-foreground">
            Toplam {summary.total} • Gosterilen {summary.shown} • Online {summary.online} • Offline {summary.offline}
          </p>
        </CardHeader>
        <CardContent className={columnSplit === 1 ? "overflow-x-auto p-0" : "p-0"}>
          {columnSplit === 1 ? (
            <table className="w-full min-w-[1450px] text-left text-xs text-foreground">
              <thead className="bg-muted/70 uppercase tracking-[0.08em] text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Label</th>
                  <th className="px-3 py-3">IP / Domain</th>
                  <th className="px-3 py-3">Bolum</th>
                  <th className="px-3 py-3">Monitoring</th>
                  <th className="px-3 py-3">Latency</th>
                  <th className="px-3 py-3">TTL</th>
                  <th className="px-3 py-3">Response IP</th>
                  <th className="px-3 py-3">Hostname</th>
                  <th className="px-3 py-3">Packet Loss</th>
                  <th className="px-3 py-3">Total Ping</th>
                  <th className="px-3 py-3">Basarili</th>
                  <th className="px-3 py-3">Uptime</th>
                  <th className="px-3 py-3">Downtime</th>
                </tr>
              </thead>
              <tbody>
                {filteredHosts.map((host: Host) => {
                  const status = getVisualStatus(host);
                  const department = getDepartmentForAddress(host.address, subnetConfigs) ?? "-";

                  return (
                    <tr
                      key={host.id}
                      className="cursor-pointer border-b border-border hover:bg-accent/50"
                      onClick={() => void loadHostDetail(host.id)}
                    >
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex h-2.5 w-2.5 rounded-full ${statusDotClass(status)}`} />
                          <Badge variant={statusBadgeVariant[status]}>{status}</Badge>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-medium">{host.label}</td>
                      <td className="px-3 py-3 text-muted-foreground">{host.address}</td>
                      <td className="px-3 py-3 text-muted-foreground">{department}</td>
                      <td className="px-3 py-3">{host.isMonitoring ? "Aktif" : "Pasif"}</td>
                      <td className="px-3 py-3">{formatLatency(host.lastLatencyMs)}</td>
                      <td className="px-3 py-3">{host.lastTtl ?? "-"}</td>
                      <td className="px-3 py-3 text-muted-foreground">{host.lastResponseIp ?? "-"}</td>
                      <td className="px-3 py-3 text-muted-foreground">{host.lastHostname ?? "-"}</td>
                      <td className="px-3 py-3">{formatPercentage(host.packetLoss)}</td>
                      <td className="px-3 py-3">{host.totalPings}</td>
                      <td className="px-3 py-3">{host.totalSuccess}</td>
                      <td className="px-3 py-3">{formatDuration(host.totalUptimeSecs)}</td>
                      <td className="px-3 py-3">{formatDuration(host.totalDowntimeSecs)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full table-fixed text-left text-sm text-foreground">
              <thead className="bg-muted/70 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
                <tr>
                  {Array.from({ length: columnSplit }).map((_, columnIndex: number) => (
                    <th
                      key={`header-${columnIndex}`}
                      className="border-r border-border px-3 py-3 align-top last:border-r-0"
                    >
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3">
                        <span>Status</span>
                        <span>Label</span>
                        <span>IP</span>
                        <span>Latency</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hostRows.map((row: Array<Host | null>, rowIndex: number) => (
                  <tr key={`row-${rowIndex}`} className="border-b border-border last:border-b-0">
                    {row.map((host: Host | null, columnIndex: number) => {
                      if (host === null) {
                        return (
                          <td
                            key={`empty-${rowIndex}-${columnIndex}`}
                            className="border-r border-border p-2 align-top last:border-r-0"
                          >
                            <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 text-muted-foreground/40">
                              <span>-</span>
                              <span>-</span>
                              <span>-</span>
                              <span>-</span>
                            </div>
                          </td>
                        );
                      }

                      const status = getVisualStatus(host);

                      return (
                        <td
                          key={host.id}
                          className="border-r border-border p-2 align-top last:border-r-0"
                        >
                          <button
                            type="button"
                            className="w-full rounded-md text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                            onClick={() => void loadHostDetail(host.id)}
                          >
                            <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 px-2 py-2">
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex h-2.5 w-2.5 rounded-full ${statusDotClass(status)}`} />
                                <Badge variant={statusBadgeVariant[status]}>{status}</Badge>
                              </div>
                              <span className="truncate font-medium text-foreground">{host.label}</span>
                              <span className="truncate text-muted-foreground">{host.address}</span>
                              <span>{formatLatency(host.lastLatencyMs)}</span>
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {filteredHosts.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Filtreye uygun host bulunamadi.</div>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
