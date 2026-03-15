import { useEffect } from "react";
import { usePingatarStore } from "@/store/use-pingatar-store";

type PingatarState = ReturnType<typeof usePingatarStore.getState>;

export function useTransientMessage(): void {
  const message = usePingatarStore((state: PingatarState) => state.message);
  const clearMessage = usePingatarStore((state: PingatarState) => state.clearMessage);

  useEffect(() => {
    if (!message) {
      return;
    }

    const timer = window.setTimeout(() => {
      clearMessage();
    }, 3000);

    return () => {
      window.clearTimeout(timer);
    };
  }, [message, clearMessage]);
}
