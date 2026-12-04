// The demo you can try without signing up (`?demo`, launch plan step 2): the demo workspace held in memory for this
// tab only, so nothing you change is kept and this browser's own workspace and settings stay as they were. Agents
// don't answer in it; the page says so (DemoBar.tsx).
import { allRecordsOf, recordsOf, workspaceOf } from "./records.ts";
import { mergeRoutineRuns } from "./routines.ts";
import type { WorkspaceData } from "./model.ts";
import type { WorkspaceStore } from "./workspace.ts";
import type { SessionStore } from "./workbench.ts";

/** A WorkspaceStore in memory: the same records IndexedDB would hold, gone when the tab closes. */
export function memoryStore(): WorkspaceStore {
  const records = new Map<string, unknown>();
  const merged = (runs: unknown) => mergeRoutineRuns((records.get("routineRuns") ?? {}) as WorkspaceData["routineRuns"], runs as WorkspaceData["routineRuns"]);
  return {
    load: async () => workspaceOf([...records]),
    async save(changes) {
      const { puts, deletes } = recordsOf(changes);
      for (const [key, value] of puts) records.set(key, key === "routineRuns" ? merged(value) : value);
      for (const key of deletes) records.delete(key);
    },
    async claimRoutine(id, due) {
      const stored = (records.get("routineRuns") ?? {}) as WorkspaceData["routineRuns"];
      const claimed = !(Date.parse(stored[id] ?? "") >= Date.parse(due));
      const receipts = claimed ? merged({ [id]: due }) : stored;
      records.set("routineRuns", receipts);
      return { claimed, receipts };
    },
    async replace(data) {
      records.clear();
      for (const [key, value] of allRecordsOf(data)) records.set(key, value);
    },
  };
}

/** The look and places of the demo stay in the tab too, never touching this browser's saved ones. */
export const memorySessions: SessionStore = { load: async () => undefined, save: async () => {} };
