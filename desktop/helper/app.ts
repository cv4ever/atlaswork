// The desktop app on the helper's pipes (agents-design D79, D86): the helper stays read-only and hands what changes
// this computer to the app, which checks it again and does it. An order goes out on stdout as one JSON line, and the
// app's answer comes back on a stdin line naming the same job. No disk access here, so tests cover it.

/**
 * `ask` writes a job's order as one line (`{"<kind>": {"job": …, …}}`) and waits for its answer, which `heard` takes
 * from a stdin line's value once `outcomeOf` reads it; an answer that never comes fails after `ms`.
 */
export function relay<Order extends object, Outcome>(write: (line: string) => void, kind: string, outcomeOf: (value: unknown) => Outcome | null,
  ms: number): { ask: (job: string, order: Order) => Promise<Outcome>; heard(value: unknown): void } {
  const waiting = new Map<string, (outcome: Outcome) => void>();
  return {
    ask(job, order) {
      const { promise, resolve, reject } = Promise.withResolvers<Outcome>();
      const timer = setTimeout(() => { waiting.delete(job); reject(new Error("no answer")); }, ms);
      waiting.set(job, (outcome) => { clearTimeout(timer); waiting.delete(job); resolve(outcome); });
      write(JSON.stringify({ [kind]: { job, ...order } }));
      return promise;
    },
    heard(value) {
      const job = typeof value === "object" && value !== null && "job" in value ? value.job : undefined;
      const outcome = outcomeOf(value);
      if (typeof job === "string" && outcome) waiting.get(job)?.(outcome);
    },
  };
}
