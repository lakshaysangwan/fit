import Box from "@mui/material/Box";
import type { Theme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { WorkoutSet } from "@shared/schemas";
import { lastLogged } from "@/lib/editing";
import { describeLast, isDistance, nameOfSet } from "@/lib/logText";
import { useStore } from "@/lib/store";
import { countDone } from "@/lib/training";
import { SIDE_BY_SIDE } from "@/lib/viewport";
import type { WorkoutLog } from "@/lib/workoutLog";
import { WIDE } from "@/theme";
import { AllDone } from "./AllDone";
import { Announcement } from "./Announcement";
import { LastTime } from "./LastTime";
import { LogPanel } from "./LogPanel";
import { LogTitle, LogTop } from "./LogTop";

/** In its column on a wide screen. */
const PANEL_WIDTH = 400;

interface Props {
  log: WorkoutLog;
  isCompact: boolean;
  isBare: boolean;
  focusCount: number;
  onLogged(): void;
  finishLabel: string;
  onFinish(): void;
}

/** The panel with the numbers and the one big button. */
export function LogArea(props: Props) {
  const { log, isCompact, isBare } = props;
  const isSideBySide = useMediaQuery(SIDE_BY_SIDE);
  const { settings } = useStore();
  const { target, justLogged, isLive } = log;
  const title = <PanelTitle log={log} />;
  return (
    <>
      <Box aria-hidden sx={fade} />
      <Box component="section" aria-label="Log" sx={panel}>
        <Announcement>{justLogged ?? ""}</Announcement>
        {isLive ? (
          <LogTop news={log.news} settings={settings} isSwapped={isBare || isSideBySide}>
            {title}
          </LogTop>
        ) : (
          title
        )}
        {target ? <CurrentSet {...props} /> : isLive && <NothingLeft {...props} />}
        {!isCompact && <WideLastTime log={log} />}
      </Box>
    </>
  );
}

/** The list fades out above the panel, so that no line of text is cut in half. */
const fade = {
  position: "relative",
  height: 0,
  zIndex: 2,
  pointerEvents: "none",
  "&::before": {
    content: '""',
    position: "absolute",
    inset: "auto 0 -1px",
    height: 56,
    background: (theme: Theme) => `linear-gradient(to bottom, transparent, ${theme.vars!.palette.background.default} 60%)`,
  },
  [SIDE_BY_SIDE]: { display: "none" },
};

const panel = {
  // Quiet controls need a shade of their own on this colour.
  "--mui-palette-surface-control": (theme: Theme) => theme.vars!.palette.surface.panelControl,
  position: "relative",
  zIndex: 2,
  flexShrink: 1,
  minHeight: 0,
  overflowY: "auto",
  p: 2,
  pt: 1.5,
  pb: "max(16px, env(safe-area-inset-bottom))",
  borderRadius: "28px 28px 0 0",
  border: 1,
  borderBottom: 0,
  borderColor: "surface.outlineStrong",
  bgcolor: "surface.panel",
  boxShadow: "0 -6px 24px rgb(0 0 0 / 0.22)",
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  alignContent: "start",
  gap: 1,
  [SIDE_BY_SIDE]: { flexShrink: 0, width: { xs: "50%", [WIDE]: PANEL_WIDTH }, maxHeight: "calc(100% - 16px)", alignSelf: "flex-start", m: 1, mr: 2, pb: 2, border: 1, borderColor: "surface.outlineStrong", borderRadius: 7, boxShadow: "none" },
};

function PanelTitle({ log: { target, entry, values, mode, lastTime, shown, isLive } }: { log: WorkoutLog }) {
  const { settings, exerciseOf } = useStore();
  if (target && entry) {
    const exercise = exerciseOf(entry.exerciseId);
    const count = entry.sets.length;
    const isWholeRun = isDistance(exercise) && mode === "whole" && count === 1;
    const place = isDistance(exercise) ? `Part ${target.index + 1}` : `Set ${target.index + 1} of ${count}`;
    return <LogTitle name={exercise.name} place={isWholeRun ? undefined : `${place}${values?.doneAt ? ", done" : ""}`} detail={describeLast(lastTime(entry.exerciseId), target.index, exercise, settings)} />;
  }
  if (!isLive) return <LogTitle name="Correct a set" detail="Tap the one you want to change" />;
  const skipped = shown.entries.filter((e) => e.skipped).length;
  const done = countDone(shown);
  return (
    <LogTitle
      name={done ? "All sets done" : "Nothing left for today"}
      detail={skipped ? `${skipped} ${skipped === 1 ? "exercise" : "exercises"} skipped for today` : `${done} logged`}
    />
  );
}

/** Every set is done or skipped. One more can be added to the exercise that was done last. */
function NothingLeft({ log, finishLabel, onFinish }: Props) {
  const { exerciseOf } = useStore();
  const last = lastLogged(log.shown);
  const entry = log.shown.entries.find((e) => e.id === last?.entryId);
  const exercise = entry && exerciseOf(entry.exerciseId);
  const more = exercise && (isDistance(exercise) ? `Add a part to ${exercise.name}` : `One more set of ${exercise.name}`);
  return <AllDone moreLabel={more} onMore={() => entry && log.addSet(entry.id)} finishLabel={finishLabel} onFinish={onFinish} justLogged={log.justLogged} />;
}

/** The log panel for the selected set. */
function CurrentSet({ log, isCompact, isBare, focusCount, onLogged }: Props) {
  const { settings, exerciseOf } = useStore();
  const { target, entry, values, mode } = log;
  if (!target || !entry || !values) return null;
  const exercise = exerciseOf(entry.exerciseId);
  const isRun = isDistance(exercise);
  const isStarted = entry.sets.some((set) => set.doneAt !== null);
  const onLog = (filled: WorkoutSet, isFromKeyboard: boolean) => {
    log.log(filled);
    if (isFromKeyboard) onLogged();
  };
  return (
    <LogPanel
      exercise={exercise}
      settings={settings}
      value={values}
      setKey={`${target.entryId}/${target.index}`}
      name={nameOfSet(exercise, target.index, entry.sets.length, mode)}
      mode={mode}
      onMode={isRun && !isStarted ? log.setMode : undefined}
      onEndRun={isRun && isStarted && values.doneAt === null ? () => log.endRun(entry.id) : undefined}
      justLogged={log.justLogged}
      isCompact={isCompact}
      isBare={isBare}
      focusCount={focusCount}
      onEdit={log.edit}
      onLog={onLog}
      onUnlog={log.unlog}
    />
  );
}

function WideLastTime({ log: { entry, lastTime } }: { log: WorkoutLog }) {
  const { settings, exerciseOf } = useStore();
  const last = entry && lastTime(entry.exerciseId);
  if (!entry || !last) return null;
  return (
    <Box sx={{ display: { xs: "none", [WIDE]: "block" }, mt: 1 }}>
      <LastTime last={last} exercise={exerciseOf(entry.exerciseId)} settings={settings} />
    </Box>
  );
}
