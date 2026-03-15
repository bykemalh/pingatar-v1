import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatTimestamp } from "@/lib/format";
import type { NoteItem } from "@/lib/types";

interface NotesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notes: NoteItem[];
  isBusy: boolean;
  onSave: (notes: NoteItem[]) => Promise<void>;
}

function createNoteId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function NotesDialog({
  open,
  onOpenChange,
  notes,
  isBusy,
  onSave,
}: NotesDialogProps): React.JSX.Element {
  const [draftNotes, setDraftNotes] = useState<NoteItem[]>(notes);
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);

  useEffect(() => {
    if (open) {
      setDraftNotes(notes);
      setSelectedId(notes[0]?.id ?? null);
    }
  }, [open, notes]);

  const selectedNote = useMemo(
    () => draftNotes.find((item) => item.id === selectedId) ?? null,
    [draftNotes, selectedId],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Notlar"
      description="Notepad mantiginda not ekleyin ve yonetin"
      className="max-w-6xl"
      footer={
        <Button
          type="button"
          disabled={isBusy}
          onClick={() => {
            void (async () => {
              await onSave(draftNotes);
              onOpenChange(false);
            })();
          }}
        >
          Kaydet
        </Button>
      }
    >
      <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Not Listesi</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const timestamp = Math.floor(Date.now() / 1000);
                const newNote: NoteItem = {
                  id: createNoteId(),
                  title: "Yeni Not",
                  content: "",
                  createdAt: timestamp,
                  updatedAt: timestamp,
                };
                setDraftNotes((current) => [newNote, ...current]);
                setSelectedId(newNote.id);
              }}
            >
              <Plus className="h-4 w-4" />
              Yeni
            </Button>
          </div>

          <div className="max-h-[52vh] space-y-1 overflow-auto">
            {draftNotes.map((item) => {
              const selected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-md border px-3 py-2 text-left ${
                    selected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:bg-accent"
                  }`}
                >
                  <p className="line-clamp-1 text-sm font-medium">{item.title || "Not"}</p>
                  <p className="mt-1 text-xs">{formatTimestamp(item.updatedAt)}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-border p-3">
          {selectedNote ? (
            <>
              <div className="flex items-center gap-2">
                <Input
                  value={selectedNote.title}
                  onChange={(event) => {
                    const title = event.target.value;
                    setDraftNotes((current) =>
                      current.map((item) =>
                        item.id === selectedNote.id
                          ? {
                              ...item,
                              title,
                              updatedAt: Math.floor(Date.now() / 1000),
                            }
                          : item,
                      ),
                    );
                  }}
                  placeholder="Baslik"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-red-500 hover:bg-accent hover:text-red-600"
                  onClick={() => {
                    setDraftNotes((current) =>
                      current.filter((item) => item.id !== selectedNote.id),
                    );
                    setSelectedId((current) => (current === selectedNote.id ? null : current));
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <textarea
                value={selectedNote.content}
                onChange={(event) => {
                  const content = event.target.value;
                  setDraftNotes((current) =>
                    current.map((item) =>
                      item.id === selectedNote.id
                        ? {
                            ...item,
                            content,
                            updatedAt: Math.floor(Date.now() / 1000),
                          }
                        : item,
                    ),
                  );
                }}
                className="h-[46vh] w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                placeholder="Orn: 192.168.1.1'de calisma var..."
              />
            </>
          ) : (
            <div className="flex h-[52vh] items-center justify-center text-sm text-muted-foreground">
              Duzenlemek icin bir not secin veya yeni not olusturun.
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
