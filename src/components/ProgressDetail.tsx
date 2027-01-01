import type { ReactNode } from "react";
import { usePeriod, useTraining } from "@/lib/progress";
import type { Period } from "@/lib/periods";
import type { Stat } from "@/lib/stats";
import { useStore } from "@/lib/store";
import type { Session } from "@/lib/totals";
import { Page } from "./Page";
import { PeriodControl } from "./PeriodControl";
import { RecordList } from "./RecordList";
import { SessionList } from "./SessionList";
import { StatsPanel } from "./StatsPanel";

interface Props {
  title: string;
  action?: ReactNode;
  stats: Stat[];
  /** Everything ever done that this page is about, newest first. */
  ever: Session[];
  what: "workouts" | "runs";
  sessionsTitle: string;
  nameOf?: (session: Session) => string;
  /** Stands between the figures and the records. */
  children?: (period: Period) => ReactNode;
}

/** The page of one exercise, or of all running together: a period, its figures, the best of all time and every session. */
export function ProgressDetail({ title, action, stats, ever, what, sessionsTitle, nameOf, children }: Props) {
  const { settings } = useStore();
  const { records } = useTraining();
  // Someone who opens an exercise wants to see how it went so far. A month that just began would show next to nothing.
  const chosen = usePeriod("all");
  return (
    <Page title={title} back="/progress" action={action}>
      <PeriodControl chosen={chosen} />
      <StatsPanel stats={stats} ever={ever} chosen={chosen} units={settings} what={what} />
      {children?.(chosen.period)}
      {/* With everything chosen, the figures above are the best of all time already. */}
      {chosen.period.kind !== "all" && <RecordList stats={stats} ever={ever} units={settings} />}
      <SessionList title={sessionsTitle} sessions={ever} records={records} units={settings} nameOf={nameOf} />
    </Page>
  );
}
