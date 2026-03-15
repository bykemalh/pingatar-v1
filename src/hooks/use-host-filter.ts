import { useMemo } from "react";
import { getVisualStatus } from "@/lib/format";
import type { Host, HostFilter } from "@/lib/types";

type ExtraSearchTerms = (host: Host) => string[];

export function useHostFilter(
  hosts: Host[],
  query: string,
  filter: HostFilter,
  extraSearchTerms?: ExtraSearchTerms,
): Host[] {
  return useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return hosts.filter((host) => {
      const status = getVisualStatus(host);
      const matchesStatus =
        filter === "all"
          ? true
          : filter === "online"
            ? status === "online"
            : filter === "offline"
              ? status === "offline" || status === "unknown"
              : status === "high-latency";

      if (!matchesStatus) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      return (
        host.label.toLowerCase().includes(normalizedQuery) ||
        host.address.toLowerCase().includes(normalizedQuery) ||
        (host.lastHostname ?? "").toLowerCase().includes(normalizedQuery) ||
        (extraSearchTerms?.(host) ?? []).some((term) =>
          term.toLowerCase().includes(normalizedQuery),
        )
      );
    });
  }, [hosts, query, filter, extraSearchTerms]);
}
