import type React from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { HostFilter } from "@/lib/types";

interface FilterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchQuery: string;
  statusFilter: HostFilter;
  onApply: (searchQuery: string, statusFilter: HostFilter) => void;
}

const filterOptions: HostFilter[] = ["all", "online", "offline", "high-latency"];

export function FilterDialog({
  open,
  onOpenChange,
  searchQuery,
  statusFilter,
  onApply,
}: FilterDialogProps): React.JSX.Element {
  const [draftQuery, setDraftQuery] = useState<string>(searchQuery);
  const [draftStatus, setDraftStatus] = useState<HostFilter>(statusFilter);

  useEffect(() => {
    if (open) {
      setDraftQuery(searchQuery);
      setDraftStatus(statusFilter);
    }
  }, [open, searchQuery, statusFilter]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Filtre"
      description="Host listesini arama (IP, label, bolum/fabrika) ve durum bazli filtreleyin"
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onApply("", "all");
              onOpenChange(false);
            }}
          >
            Temizle
          </Button>
          <Button
            type="button"
            onClick={() => {
              onApply(draftQuery, draftStatus);
              onOpenChange(false);
            }}
          >
            Uygula
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">Arama</label>
          <Input
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Label, IP veya domain"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs text-muted-foreground">Durum</label>
          <Select
            value={draftStatus}
            onChange={(event) => setDraftStatus(event.target.value as HostFilter)}
          >
            {filterOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </Dialog>
  );
}
