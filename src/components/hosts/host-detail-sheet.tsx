import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import {
  formatDuration,
  formatLatency,
  formatPercentage,
  formatTimestamp,
  getVisualStatus,
  type VisualStatus,
} from "@/lib/format";
import type { HostDetail, PingStatus } from "@/lib/types";

interface HostDetailSheetProps {
  detail: HostDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const statusToBadgeVariant: Record<VisualStatus, "success" | "warning" | "destructive" | "secondary"> = {
  online: "success",
  "high-latency": "warning",
  offline: "destructive",
  unknown: "secondary",
};

const statusLabel: Record<PingStatus, string> = {
  online: "Online",
  timeout: "Timeout",
  error: "Error",
  unknown: "Unknown",
};

export function HostDetailSheet({ detail, open, onOpenChange }: HostDetailSheetProps): React.JSX.Element {
  if (!detail) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title="Host Detail" subtitle="No host selected">
        <p className="text-sm text-muted-foreground">Select a host to view full statistics.</p>
      </Sheet>
    );
  }

  const visualStatus = getVisualStatus(detail.host);
  const activeDowntime = detail.host.downSince
    ? Math.max(Math.floor(Date.now() / 1000) - detail.host.downSince, 0)
    : 0;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={detail.host.label}
      subtitle={`${detail.host.address} • ${statusLabel[detail.host.lastStatus]}`}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Health Metrics</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>
                Status: <Badge variant={statusToBadgeVariant[visualStatus]}>{visualStatus}</Badge>
              </p>
              <p>Response IP: {detail.host.lastResponseIp ?? "-"}</p>
              <p>Hostname: {detail.host.lastHostname ?? "-"}</p>
              <p>TTL: {detail.host.lastTtl ?? "-"}</p>
              <p>Packet loss: {formatPercentage(detail.host.packetLoss)}</p>
              <p>Aktif kesinti: {formatDuration(activeDowntime)}</p>
              <p>Son ping: {formatTimestamp(detail.host.lastPingAt ?? 0)}</p>
              <p>Olusturma: {formatTimestamp(detail.host.createdAt)}</p>
              <p>Guncelleme: {formatTimestamp(detail.host.updatedAt)}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Latency Stats</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>Min latency: {formatLatency(detail.minLatencyMs)}</p>
              <p>Max latency: {formatLatency(detail.maxLatencyMs)}</p>
              <p>Average latency: {formatLatency(detail.avgLatencyMs)}</p>
              <p>Continuous downtime: {formatDuration(detail.continuousDowntimeSecs)}</p>
              <p>Total uptime: {formatPercentage(detail.uptimePercentage)}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Latency History (Last 100 Results)</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={detail.latencyHistory} margin={{ top: 8, right: 10, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.18)" />
                <XAxis
                  dataKey="timestamp"
                  minTickGap={24}
                  tickFormatter={(value: number) => new Date(value * 1000).toLocaleTimeString()}
                  stroke="rgba(148, 163, 184, 0.8)"
                />
                <YAxis stroke="rgba(148, 163, 184, 0.8)" tickFormatter={(value: number) => `${value}ms`} />
                <Tooltip
                  labelFormatter={(value: number) => formatTimestamp(value)}
                  formatter={(value: number) => [`${value.toFixed(2)} ms`, "Latency"]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid rgba(148, 163, 184, 0.25)",
                    background: "rgba(8, 14, 28, 0.92)",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="latencyMs"
                  stroke="#2dd4bf"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Recent Logs (Last 20)</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/50 text-muted-foreground">
                  <th className="pb-2 pr-3">Timestamp</th>
                  <th className="pb-2 pr-3">Status</th>
                  <th className="pb-2 pr-3">Latency</th>
                  <th className="pb-2 pr-3">TTL</th>
                  <th className="pb-2 pr-3">Packet Loss</th>
                </tr>
              </thead>
              <tbody>
                {detail.recentLogs.map((log) => (
                  <tr key={log.id} className="border-b border-border/30 last:border-0">
                    <td className="py-2 pr-3 text-muted-foreground">{formatTimestamp(log.timestamp)}</td>
                    <td className="py-2 pr-3">{statusLabel[log.status]}</td>
                    <td className="py-2 pr-3">{formatLatency(log.latencyMs)}</td>
                    <td className="py-2 pr-3">{log.ttl ?? "-"}</td>
                    <td className="py-2 pr-3">{formatPercentage(log.packetLoss)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </Sheet>
  );
}
