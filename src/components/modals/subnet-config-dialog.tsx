import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { SubnetConfig } from "@/lib/types";

interface SubnetConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  configs: SubnetConfig[];
  isBusy: boolean;
  onSave: (configs: SubnetConfig[]) => Promise<void>;
}

function createDraftId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function SubnetConfigDialog({
  open,
  onOpenChange,
  configs,
  isBusy,
  onSave,
}: SubnetConfigDialogProps): React.JSX.Element {
  const [draft, setDraft] = useState<SubnetConfig[]>(configs);

  useEffect(() => {
    if (open) {
      setDraft(configs);
    }
  }, [open, configs]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Subnet Konfigurasyonu"
      description="Bolum/fabrika bazli subnet tanimlarini yonetin"
      className="max-w-6xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setDraft((current) => [
                ...current,
                {
                  id: createDraftId(),
                  departmentName: "",
                  subnetPrefix: "",
                  description: null,
                },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            Yeni Satir
          </Button>
          <Button
            type="button"
            disabled={isBusy}
            onClick={() => {
              void (async () => {
                await onSave(draft);
                onOpenChange(false);
              })();
            }}
          >
            Kaydet
          </Button>
        </>
      }
    >
      <div className="max-h-[58vh] overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[960px] text-left text-sm text-foreground">
          <thead className="bg-muted/80 text-xs uppercase tracking-[0.08em] text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Bolum/Fabrika</th>
              <th className="px-3 py-2">Subnet Prefix</th>
              <th className="px-3 py-2">Aciklama</th>
              <th className="px-3 py-2">Sil</th>
            </tr>
          </thead>
          <tbody>
            {draft.map((item) => (
              <tr key={item.id} className="border-b border-border">
                <td className="px-3 py-2">
                  <Input
                    value={item.departmentName}
                    onChange={(event) =>
                      setDraft((current) =>
                        current.map((entry) =>
                          entry.id === item.id
                            ? { ...entry, departmentName: event.target.value }
                            : entry,
                        ),
                      )
                    }
                    placeholder="Orn: Konfeksiyon"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={item.subnetPrefix}
                    onChange={(event) =>
                      setDraft((current) =>
                        current.map((entry) =>
                          entry.id === item.id
                            ? { ...entry, subnetPrefix: event.target.value }
                            : entry,
                        ),
                      )
                    }
                    placeholder="Orn: 19 veya 192.168.19 veya 192.168.19.0/24"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={item.description ?? ""}
                    onChange={(event) =>
                      setDraft((current) =>
                        current.map((entry) =>
                          entry.id === item.id
                            ? {
                                ...entry,
                                description: event.target.value.trim() ? event.target.value : null,
                              }
                            : entry,
                        ),
                      )
                    }
                    placeholder="Opsiyonel not"
                  />
                </td>
                <td className="px-3 py-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-red-500 hover:bg-accent hover:text-red-600"
                    onClick={() =>
                      setDraft((current) => current.filter((entry) => entry.id !== item.id))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {draft.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Subnet kaydi yok.</div>
        ) : null}
      </div>
    </Dialog>
  );
}
