import { useSyncExternalStore } from "react";
import type { Store } from "./store.js";
import type { DashboardState } from "./types.js";

export function useStore(store: Store): DashboardState {
  return useSyncExternalStore(
    store.subscribe,
    store.getState,
  );
}
