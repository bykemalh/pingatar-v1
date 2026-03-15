import { X } from "lucide-react";
import { createPortal } from "react-dom";
import type React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  className,
}: SheetProps): React.JSX.Element | null {
  if (typeof document === "undefined" || !open) {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm" onClick={() => onOpenChange(false)}>
      <aside
        className={cn(
          "absolute inset-y-0 right-0 w-full max-w-2xl overflow-y-auto border-l border-border bg-card p-6 text-card-foreground shadow-surface",
          className,
        )}
        onClick={(event: React.MouseEvent<HTMLElement>) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{title}</h2>
            {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => onOpenChange(false)}
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {children}
      </aside>
    </div>,
    document.body,
  );
}
