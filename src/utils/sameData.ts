import { useRef } from 'react';

/** An object literal: not an array, nor an instance of a class (a player, a ref...). @internal */
export const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * Whether two values hold the same data: plain objects and arrays compare by content at any depth,
 * everything else (functions and class instances included) by identity. Inline `config` and `theme` props arrive as new
 * objects on every render of the parent, and must not produce a new state when nothing changed.
 * @internal
 */
export function isSameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isSameData(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every((key) => isSameData(a[key], b[key]));
}

/**
 * `next`, with `prev` (or the part of it) in place of every group whose content is the same: an
 * inline callback in `config` then gives a new `config` but the same `theme`, and a new subtitle
 * style the same `theme.colors`, so their readers don't re-render.
 * @internal
 */
export function keepUnchanged<T>(prev: T, next: T): T {
  if (isSameData(prev, next)) return prev;
  if (!isPlainObject(prev) || !isPlainObject(next)) return next;
  const kept: Record<string, unknown> = {};
  for (const key of Object.keys(next)) kept[key] = keepUnchanged(prev[key], next[key]);
  return kept as T;
}

/**
 * This render's value, with the earlier render's value (or the parts of it) wherever the content is
 * the same, so an inline object prop (`viewProps={{ poster: { uri } }}`) keeps its identity for
 * memoized children.
 *
 * @param {T} value - This render's value.
 * @returns {T} The value, reusing the unchanged parts.
 * @internal
 */
export const useSameData = <T>(value: T): T => {
  const kept = useRef(value);
  kept.current = keepUnchanged(kept.current, value);
  return kept.current;
};
