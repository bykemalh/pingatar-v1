import { useEffect } from "react";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;

export function useSelectedHostDetail(): void {
  const selectedHostId = usePingatarStore((state: PingatarState) => state.selectedHostId);
  const loadHostDetail = usePingatarStore((state: PingatarState) => state.loadHostDetail);

  useEffect(() => {
    if (!selectedHostId) {
      return;
    }

    void loadHostDetail(selectedHostId);
    const timer = window.setInterval(() => {
      void loadHostDetail(selectedHostId);
    }, 4000);

    return () => {
      window.clearInterval(timer);
    };
  }, [selectedHostId, loadHostDetail]);
}
