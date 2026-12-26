import { useEffect, useState } from 'preact/hooks';

/** Valeur observable minimale, partagée entre la logique et l'interface. */
export class Store<T> {
  private subs = new Set<() => void>();
  constructor(private v: T) {}
  get() { return this.v; }
  set(v: T) { if (v !== this.v) { this.v = v; this.subs.forEach((f) => f()); } }
  sub(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
}

export function useStore<T>(s: Store<T>): T {
  const [, tick] = useState(0);
  useEffect(() => { tick((n) => n + 1); return s.sub(() => tick((n) => n + 1)); }, [s]);
  return s.get();
}
