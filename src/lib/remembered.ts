import { useSyncExternalStore } from "react";

export interface Remembered<T> {
  get(): T;
  set(value: T): void;
  /** Reads the value in a component and keeps up with changes. */
  use(): T;
}

function read<T>(key: string, initial: T): T {
  try {
    const text = sessionStorage.getItem(key);
    return text === null ? initial : (JSON.parse(text) as T);
  } catch {
    return initial;
  }
}

/**
 * A value that outlives the screen it is shown on: leaving the page or reloading the app keeps it. For small things that
 * belong to this moment on this device. Anything worth keeping goes in the store.
 */
export function remembered<T>(key: string, initial: T): Remembered<T> {
  let value = read(key, initial);
  const listeners = new Set<() => void>();
  const get = () => value;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    get,
    set(next) {
      value = next;
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage can be full or switched off. The value still works until the app is closed.
      }
      for (const listener of listeners) listener();
    },
    use: () => useSyncExternalStore(subscribe, get),
  };
}
