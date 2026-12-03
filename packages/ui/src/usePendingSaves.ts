import { useRef, useState } from "react";

/**
 * How long a change keeps showing after its saves finish, at most, if the vault never catches up
 * with it (such as when the file is changed elsewhere meanwhile).
 */
const SETTLE_MS = 3000;

interface Pending<P> {
  /** What to show until the vault has the change. */
  plan: P;
  /** How many saves haven't finished. */
  saving: number;
}

/**
 * Keeps a change showing while it's saved: `usePendingOrder` and `usePendingSlots` plan what to
 * show, and this holds it until they see the vault has caught up. Saves run one after another. A
 * save that fails shows the vault again, as some of it may not have been saved.
 */
export function usePendingSaves<P>(): {
  /** The latest change still showing, or null to show the vault. */
  plan: P | null;
  /** How many saves haven't finished. */
  saving: number;
  /** Shows the vault again. It can be called while rendering. */
  clear: () => void;
  /** Shows `plan` at once, and runs `save` after the saves before it. */
  start: (plan: P, save: () => Promise<boolean>) => void;
} {
  const [pending, setPending] = useState<Pending<P> | null>(null);
  const queue = useRef(Promise.resolve());

  const start = (plan: P, save: () => Promise<boolean>) => {
    setPending((current) => ({ plan, saving: (current?.saving ?? 0) + 1 }));
    queue.current = queue.current.then(async () => {
      if (!(await save().catch(() => false))) {
        setPending(null);
        return;
      }
      setPending((current) => current && { ...current, saving: current.saving - 1 });
      window.setTimeout(() => {
        setPending((current) => (current?.plan === plan && current.saving === 0 ? null : current));
      }, SETTLE_MS);
    });
  };

  return {
    plan: pending?.plan ?? null,
    saving: pending?.saving ?? 0,
    clear: () => setPending(null),
    start,
  };
}
