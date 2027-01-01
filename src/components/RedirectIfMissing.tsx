import { useLiveQuery } from "dexie-react-hooks";
import { Navigate } from "react-router";
import type { Workout } from "@shared/schemas";
import { useStore } from "@/lib/store";

interface Props {
  isIt(workout: Workout & { id: string }): boolean;
  to: string;
}

/**
 * For a page whose workout is not in the store. The store hears about a change a moment after it is written, so a
 * workout that was started or saved just now can look missing. This asks the database itself before leaving.
 */
export function RedirectIfMissing({ isIt, to }: Props) {
  const { db } = useStore();
  const exists = useLiveQuery(async () => (await db.live("workout")).some(isIt), [db]);
  return exists === false ? <Navigate to={to} replace /> : null;
}
