import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatLatency, formatPercentage, formatTimestamp } from "@/lib/format";
import type { LogSessionInfo, PingStatus, SessionLogLine } from "@/lib/types";

interface LogsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: SessionLogLine[];
  activeSession: LogSessionInfo | null;
  onRefresh: () => Promise<void>;
  isBusy: boolean;
}

const statusFilters: Array<PingStatus | "all"> = ["all", "online", "timeout", "error", "unknown"];

export function LogsDialog({
  open,
  onOpenChange,
  logs,
  activeSession,
  onRefresh,
  isBusy,
}: LogsDialogProps): React.JSX.Element {
  const [query, setQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<PingStatus | "all">("all");

  useEffect(() => {
    if (open) {
      void onRefresh();
    }
  }, [open, onRefresh]);

  const last20 = useMemo(() => logs.slice(-20), [logs]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return last20.filter((line: SessionLogLine) => {
      const statusMatches = statusFilter === "all" ? true : line.status === statusFilter;
      if (!statusMatches) {
        return false;
      }

      if (!normalized) {
        return true;
      }

      return (
        line.hostLabel.toLowerCase().includes(normalized) ||
        line.hostAddress.toLowerCase().includes(normalized) ||
        line.message.toLowerCase().includes(normalized)
      );
    });
  }, [last20, query, statusFilter]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Logs"
      description="Son 20 log satiri (canli guncel)"
      className="max-w-6xl"
      footer={
        <Button type="button" variant="outline" disabled={isBusy} onClick={() => void onRefresh()}>
          Yenile
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-4">
          <Input
            className="sm:col-span-3"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Arama: host, ip, mesaj"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as PingStatus | "all")}
          >
            {statusFilters.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          Session file: {activeSession?.fileName ?? "-"}
          {activeSession?.filePath ? ` • ${activeSession.filePath}` : ""}
        </p>

        <div className="max-h-[58vh] overflow-auto rounded-lg border border-border">
          <table className="w-full min-w-[1000px] text-left text-xs text-foreground">
            <thead className="bg-muted/80 uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Host</th>
                <th className="px-3 py-2">Address</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Latency</th>
                <th className="px-3 py-2">TTL</th>
                <th className="px-3 py-2">Loss</th>
                <th className="px-3 py-2">Message</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((line: SessionLogLine) => (
                <tr key={`${line.sessionId}-${line.timestamp}-${line.hostAddress}`} className="border-b border-border">
                  <td className="px-3 py-2 text-muted-foreground">{formatTimestamp(line.timestamp)}</td>
                  <td className="px-3 py-2 text-foreground">{line.hostLabel}</td>
                  <td className="px-3 py-2 text-muted-foreground">{line.hostAddress}</td>
                  <td className="px-3 py-2">{line.status}</td>
                  <td className="px-3 py-2">{formatLatency(line.latencyMs)}</td>
                  <td className="px-3 py-2">{line.ttl ?? "-"}</td>
                  <td className="px-3 py-2">{formatPercentage(line.packetLoss)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{line.message}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Log bulunamadi.</div>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
