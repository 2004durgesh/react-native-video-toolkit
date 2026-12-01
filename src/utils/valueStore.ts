import { useRef, useSyncExternalStore } from 'react';

/**
 * A value kept outside React state. Only the components that read it with `useStoreValue` re-render
 * when it changes, not the one that owns it.
 * @internal
 */
export interface ValueStore<T> {
  get(): T;
  /** Changes the value and tells the readers, unless it's the same as before. */
  set(value: T): void;
  subscribe(listener: () => void): () => void;
}

/**
 * Creates a `ValueStore`.
 *
 * @param {T} initial - The starting value.
 * @param {(a: T, b: T) => boolean} isSame - Whether two values are the same, so setting it again tells no one.
 * @returns {ValueStore<T>} The store.
 * @internal
 */
export const createValueStore = <T>(initial: T, isSame: (a: T, b: T) => boolean = Object.is): ValueStore<T> => {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (isSame(value, next)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/**
 * Creates a `ValueStore` once for the component's lifetime.
 *
 * @param {T} initial - The starting value.
 * @param {(a: T, b: T) => boolean} isSame - Whether two values are the same.
 * @returns {ValueStore<T>} The same store on every render.
 * @internal
 */
export const useValueStore = <T>(initial: T, isSame?: (a: T, b: T) => boolean): ValueStore<T> => {
  const store = useRef<ValueStore<T> | null>(null);
  if (!store.current) store.current = createValueStore(initial, isSame);
  return store.current;
};

const identity = <T>(value: T) => value;

/**
 * Reads a `ValueStore`, re-rendering when the selected part changes.
 *
 * @param {ValueStore<T>} store - The store to read.
 * @param {(value: T) => S} select - Picks the part to read. Return a primitive or a stored object.
 * @returns {S} The selected part of the value.
 * @internal
 */
export function useStoreValue<T>(store: ValueStore<T>): T;
export function useStoreValue<T, S>(store: ValueStore<T>, select: (value: T) => S): S;
export function useStoreValue<T, S>(store: ValueStore<T>, select: (value: T) => S = identity as (value: T) => S): S {
  const getSnapshot = () => select(store.get());
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}
