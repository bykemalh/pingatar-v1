import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { importHistoryCsv, importHistoryJson, importHostsCsv, importHostsJson } from "@/lib/api";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMessage: (message: string) => void;
  onAfterImport: () => Promise<void>;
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

export function ImportDialog({
  open,
  onOpenChange,
  onMessage,
  onAfterImport,
}: ImportDialogProps): React.JSX.Element {
  const runImport = async (
    mode: "hosts" | "logs",
    extensions: Array<"json" | "csv">,
  ): Promise<void> => {
    const path = normalizeDialogSelection(
      await openFileDialog({
        multiple: false,
        filters: [
          {
            name: "Data",
            extensions,
          },
        ],
      }),
    );

    if (!path) {
      return;
    }

    try {
      const result =
        mode === "hosts"
          ? path.endsWith(".csv")
            ? await importHostsCsv(path)
            : await importHostsJson(path)
          : path.endsWith(".csv")
            ? await importHistoryCsv(path)
            : await importHistoryJson(path);

      await onAfterImport();
      onMessage(`Import tamamlandi: ${result.imported} / atlanan ${result.skipped}`);
    } catch (error) {
      onMessage(`Import hatasi: ${String(error)}`);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import"
      description="Hosts veya logs dosyalarini ice aktar"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" onClick={() => void runImport("hosts", ["json", "csv"])}>
          Import Hosts
        </Button>
        <Button type="button" variant="outline" onClick={() => void runImport("logs", ["json", "csv"])}>
          Import Logs
        </Button>
      </div>
    </Dialog>
  );
}
