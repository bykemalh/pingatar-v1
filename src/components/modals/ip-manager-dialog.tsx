import { Pencil, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useHostFilter } from "@/hooks/use-host-filter";
import { formatLatency, getVisualStatus, type VisualStatus } from "@/lib/format";
import { getDepartmentForAddress } from "@/lib/subnet";
import type { Host, HostFilter } from "@/lib/types";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;

const filterOptions: HostFilter[] = ["all", "online", "offline", "high-latency"];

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

interface IpManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function IpManagerDialog({ open, onOpenChange }: IpManagerDialogProps): React.JSX.Element {
  const hosts = usePingatarStore((state: PingatarState) => state.hosts);
  const subnetConfigs = usePingatarStore((state: PingatarState) => state.subnetConfigs);
  const isMutating = usePingatarStore((state: PingatarState) => state.isMutating);
  const addHost = usePingatarStore((state: PingatarState) => state.addHost);
  const updateHost = usePingatarStore((state: PingatarState) => state.updateHost);
  const removeHost = usePingatarStore((state: PingatarState) => state.removeHost);
  const startHost = usePingatarStore((state: PingatarState) => state.startHost);
  const stopHost = usePingatarStore((state: PingatarState) => state.stopHost);

  const [query, setQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<HostFilter>("all");

  const [newLabel, setNewLabel] = useState<string>("");
  const [newAddress, setNewAddress] = useState<string>("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState<string>("");
  const [editingAddress, setEditingAddress] = useState<string>("");

  const filteredHosts = useHostFilter(hosts, query, statusFilter, (host: Host) => {
    const department = getDepartmentForAddress(host.address, subnetConfigs);
    return department ? [department] : [];
  });

  const summary = useMemo(() => {
    return {
      total: hosts.length,
      shown: filteredHosts.length,
    };
  }, [hosts, filteredHosts]);

  const beginEdit = (host: Host): void => {
    setEditingId(host.id);
    setEditingLabel(host.label);
    setEditingAddress(host.address);
  };

  const cancelEdit = (): void => {
    setEditingId(null);
    setEditingLabel("");
    setEditingAddress("");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit IP"
      description="IP/domain ekle, ara, filtrele, guncelle veya sil"
      className="max-w-6xl"
    >
      <div className="space-y-4">
        <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-3">
          <Input
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
            placeholder="Label"
          />
          <Input
            value={newAddress}
            onChange={(event) => setNewAddress(event.target.value)}
            placeholder="IP / domain"
          />
          <Button
            type="button"
            disabled={isMutating || !newAddress.trim()}
            onClick={() => {
              void addHost(newLabel, newAddress).then(() => {
                setNewLabel("");
                setNewAddress("");
              });
            }}
          >
            Ekle
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            className="sm:col-span-2"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ara: label, IP, domain"
          />
          <Select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as HostFilter)}
          >
            {filterOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          Gosterilen {summary.shown} / Toplam {summary.total}
        </p>

        <div className="max-h-[54vh] overflow-auto rounded-lg border border-border">
          <table className="w-full min-w-[960px] text-left text-sm text-foreground">
            <thead className="bg-muted/80 text-xs uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Durum</th>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">IP / Domain</th>
                <th className="px-3 py-2">Bolum</th>
                <th className="px-3 py-2">Latency</th>
                <th className="px-3 py-2">Monitor</th>
                <th className="px-3 py-2">Islemler</th>
              </tr>
            </thead>
            <tbody>
              {filteredHosts.map((host: Host) => {
                const status = getVisualStatus(host);
                const isEditing = editingId === host.id;
                const department = getDepartmentForAddress(host.address, subnetConfigs) ?? "-";

                return (
                  <tr key={host.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex h-2.5 w-2.5 rounded-full ${statusDotClass(status)}`} />
                        <span className="text-xs text-muted-foreground">{status}</span>
                      </div>
                    </td>

                    <td className="px-3 py-2">
                      {isEditing ? (
                        <Input value={editingLabel} onChange={(event) => setEditingLabel(event.target.value)} />
                      ) : (
                        <span>{host.label}</span>
                      )}
                    </td>

                    <td className="px-3 py-2">
                      {isEditing ? (
                        <Input
                          value={editingAddress}
                          onChange={(event) => setEditingAddress(event.target.value)}
                        />
                      ) : (
                        <span className="text-muted-foreground">{host.address}</span>
                      )}
                    </td>

                    <td className="px-3 py-2 text-muted-foreground">{department}</td>

                    <td className="px-3 py-2">{formatLatency(host.lastLatencyMs)}</td>

                    <td className="px-3 py-2">
                      {host.isMonitoring ? (
                        <Button
                          type="button"
                          size="sm"
                          className="bg-red-600 text-white hover:bg-red-500"
                          disabled={isMutating}
                          onClick={() => void stopHost(host.id)}
                        >
                          Stop
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="bg-green-600 text-white hover:bg-green-500"
                          disabled={isMutating}
                          onClick={() => void startHost(host.id)}
                        >
                          Start
                        </Button>
                      )}
                    </td>

                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {isEditing ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isMutating || !editingAddress.trim()}
                              onClick={() => {
                                void updateHost(host.id, editingLabel, editingAddress).then(() => {
                                  cancelEdit();
                                });
                              }}
                            >
                              Kaydet
                            </Button>
                            <Button type="button" size="icon" variant="ghost" onClick={cancelEdit}>
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-muted-foreground hover:bg-accent hover:text-foreground"
                              onClick={() => beginEdit(host)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="text-red-500 hover:bg-accent hover:text-red-600"
                              disabled={isMutating}
                              onClick={() => void removeHost(host.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Dialog>
  );
}
