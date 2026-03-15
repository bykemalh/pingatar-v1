import type { Host } from "@/lib/types";

export type VisualStatus = "online" | "high-latency" | "offline" | "unknown";

export function getVisualStatus(host: Host): VisualStatus {
  if (host.lastStatus === "online") {
    if ((host.lastLatencyMs ?? 0) > 100) {
      return "high-latency";
    }
    return "online";
  }

  if (host.lastStatus === "timeout" || host.lastStatus === "error") {
    return "offline";
  }

  return "unknown";
}

export function formatLatency(value: number | null): string {
  if (value === null) {
    return "-";
  }
  return `${value.toFixed(2)} ms`;
}

export function formatPercentage(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function formatTimestamp(timestamp: number): string {
  if (timestamp <= 0) {
    return "-";
  }

  return new Date(timestamp * 1000).toLocaleString();
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) {
    return "0s";
  }

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const segments: string[] = [];
  if (days > 0) {
    segments.push(`${days}d`);
  }
  if (hours > 0 || days > 0) {
    segments.push(`${hours}h`);
  }
  if (minutes > 0 || hours > 0 || days > 0) {
    segments.push(`${minutes}m`);
  }
  segments.push(`${secs}s`);

  return segments.join(" ");
}
