export type CompanionState = "idle" | "listening" | "thinking" | "speaking";

let current: CompanionState = "idle";
const listeners = new Set<(state: CompanionState) => void>();

export function setCompanionState(next: CompanionState): void {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener(current));
}

export function subscribeCompanion(listener: (state: CompanionState) => void): () => void {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}
