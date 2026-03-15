import { save } from "@tauri-apps/plugin-dialog";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  exportHistoryCsv,
  exportHistoryJson,
  exportHostsCsv,
  exportHostsJson,
  exportPdfReport,
} from "@/lib/api";

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMessage: (message: string) => void;
}

function normalizeDialogSelection(selection: string | string[] | null): string | null {
  if (typeof selection === "string") {
    return selection;
  }
  if (Array.isArray(selection) && selection.length > 0) {
    return selection[0] ?? null;
  }
  return null;
}

export function ExportDialog({ open, onOpenChange, onMessage }: ExportDialogProps): React.JSX.Element {
  const runExport = async (
    defaultPath: string,
    extension: "json" | "csv" | "pdf",
    execute: (path: string) => Promise<void>,
  ): Promise<void> => {
    const path = normalizeDialogSelection(
      await save({
        defaultPath,
        filters: [
          {
            name: extension.toUpperCase(),
            extensions: [extension],
          },
        ],
      }),
    );

    if (!path) {
      return;
    }

    try {
      await execute(path);
      onMessage(`Export tamamlandi: ${path}`);
    } catch (error) {
      onMessage(`Export hatasi: ${String(error)}`);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Export"
      description="Hosts, logs ve PDF rapor disari aktar"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" variant="outline" onClick={() => void runExport("pingatar-hosts.json", "json", exportHostsJson)}>
          Hosts JSON
        </Button>
        <Button type="button" variant="outline" onClick={() => void runExport("pingatar-hosts.csv", "csv", exportHostsCsv)}>
          Hosts CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => void runExport("pingatar-history.json", "json", exportHistoryJson)}
        >
          Logs JSON
        </Button>
        <Button type="button" variant="outline" onClick={() => void runExport("pingatar-history.csv", "csv", exportHistoryCsv)}>
          Logs CSV
        </Button>
        <Button
          type="button"
          className="sm:col-span-2"
          onClick={() => void runExport("pingatar-report.pdf", "pdf", exportPdfReport)}
        >
          PDF Report
        </Button>
      </div>
    </Dialog>
  );
}
