import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import type { HostUpdateEvent, SessionLogLine } from "@/lib/types";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;

export function useAppBootstrap(): void {
  const initialize = usePingatarStore((state: PingatarState) => state.initialize);
  const applyHostUpdate = usePingatarStore((state: PingatarState) => state.applyHostUpdate);
  const applyLiveLogLine = usePingatarStore((state: PingatarState) => state.applyLiveLogLine);

  useEffect(() => {
    let isMounted = true;
    let unlistenHost: (() => void) | null = null;
    let unlistenLog: (() => void) | null = null;

    void (async () => {
      await initialize();
      const hostCleanup = await listen<HostUpdateEvent>("host-updated", (event) => {
        if (isMounted) {
          applyHostUpdate(event.payload);
        }
      });

      const logCleanup = await listen<SessionLogLine>("log-line", (event) => {
        if (isMounted) {
          applyLiveLogLine(event.payload);
        }
      });

      unlistenHost = hostCleanup;
      unlistenLog = logCleanup;
    })();

    return () => {
      isMounted = false;
      if (unlistenHost) {
        unlistenHost();
      }
      if (unlistenLog) {
        unlistenLog();
      }
    };
  }, [initialize, applyHostUpdate, applyLiveLogLine]);
}
