import type React from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatTimestamp } from "@/lib/format";
import type { NotificationItem } from "@/lib/types";

interface NotificationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notifications: NotificationItem[];
  onMarkAsRead: (id: string) => void;
  onClear: () => void;
}

export function NotificationsDialog({
  open,
  onOpenChange,
  notifications,
  onMarkAsRead,
  onClear,
}: NotificationsDialogProps): React.JSX.Element {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Bildirimler"
      description="Kesinti bildirimi listesi"
      className="max-w-5xl"
      footer={
        <Button type="button" variant="outline" onClick={onClear}>
          Tumunu Temizle
        </Button>
      }
    >
      <div className="max-h-[60vh] overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[820px] text-left text-sm text-foreground">
          <thead className="bg-muted/80 text-xs uppercase tracking-[0.08em] text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Zaman</th>
              <th className="px-3 py-2">Host</th>
              <th className="px-3 py-2">Adres</th>
              <th className="px-3 py-2">Mesaj</th>
              <th className="px-3 py-2">Durum</th>
            </tr>
          </thead>
          <tbody>
            {notifications.map((item) => (
              <tr key={item.id} className="border-b border-border">
                <td className="px-3 py-2 text-muted-foreground">{formatTimestamp(item.createdAt)}</td>
                <td className="px-3 py-2">{item.hostLabel}</td>
                <td className="px-3 py-2 text-muted-foreground">{item.hostAddress}</td>
                <td className="px-3 py-2">{item.message}</td>
                <td className="px-3 py-2">
                  {item.read ? (
                    <span className="text-muted-foreground">Okundu</span>
                  ) : (
                    <Button type="button" size="sm" onClick={() => onMarkAsRead(item.id)}>
                      Okundu Yap
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {notifications.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Henuz bildirim yok.</div>
        ) : null}
      </div>
    </Dialog>
  );
}
