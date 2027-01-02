import AddIcon from "@mui/icons-material/AddRounded";
import MoreIcon from "@mui/icons-material/MoreVertRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import type { Exercise, Settings, WorkoutEntry } from "@shared/schemas";
import { useMenu } from "@/lib/hooks";
import { describeSet, isDistance, nameOfSet, sentence } from "@/lib/logText";
import { formatAverage, formatTotal, nameAndPlace, runTotal, type RunMode } from "@/lib/parts";
import { isLoggable, isSteady } from "@/lib/training";
import { formatDistance } from "@/lib/units";
import { rowAction } from "@/theme";
import { PlateBars, type BarState } from "./PlateBars";
import { SetRow } from "./SetRow";

/** What can be done with an exercise. The ones left out are not offered. */
export interface EntryActions {
  select(index: number): void;
  addSet(): void;
  removeSelected(): void;
  move(by: -1 | 1): void;
  replace(): void;
  skip?(): void;
  unskip?(): void;
  remove(): void;
}

interface Props {
  entry: WorkoutEntry;
  exercise: Exercise;
  settings: Settings;
  mode: RunMode;
  /** The selected set, when it belongs to this exercise. */
  selected: number | null;
  isOpen: boolean;
  /** Which sets hold a record. */
  records: ReadonlySet<number>;
  canMoveUp: boolean;
  canMoveDown: boolean;
  actions: EntryActions;
}

/** One exercise. Open while it is being done; otherwise a single line, so the whole workout fits on the screen. */
export function EntryCard(props: Props) {
  const { entry, exercise, settings, records, isOpen, actions } = props;
  const isDone = (index: number) => entry.sets[index]?.doneAt !== null;
  const bars = entry.sets.map((_, i): BarState => (!isDone(i) ? "todo" : records.has(i) ? "record" : "done"));
  const { name, place } = nameAndPlace(exercise.name);
  const open = () => {
    const firstOpen = entry.sets.findIndex((set) => set.doneAt === null);
    actions.select(firstOpen === -1 ? entry.sets.length - 1 : firstOpen);
  };
  return (
    <Card component="section" aria-label={exercise.name} sx={{ flexShrink: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", pr: 0.5 }}>
        <ButtonBase
          onClick={open}
          aria-expanded={isOpen}
          sx={{ ...rowAction, flex: 1, minWidth: 0, minHeight: 64, flexDirection: "column", alignItems: "flex-start", justifyContent: "center", gap: 0.25, textAlign: "left" }}
        >
          <Typography variant="h3" sx={{ maxWidth: "100%", overflowWrap: "anywhere", color: entry.skipped ? "text.secondary" : undefined }}>
            {name}
          </Typography>
          {entry.skipped ? (
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Skipped for today
            </Typography>
          ) : (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <PlateBars bars={bars} label={`${bars.filter((bar) => bar !== "todo").length} of ${bars.length} done`} />
              {(place || !isOpen) && (
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  {[place, !isOpen && summaryOf(entry, exercise, settings)].filter(Boolean).join(" · ")}
                </Typography>
              )}
            </Box>
          )}
        </ButtonBase>
        <EntryMenu {...props} />
      </Box>
      {isOpen && <SetList {...props} />}
    </Card>
  );
}

/** What comes next in a closed exercise, or how it ended. Says nothing when there are no numbers yet. */
function summaryOf({ sets }: WorkoutEntry, exercise: Exercise, settings: Settings): string | null {
  if (isDistance(exercise)) return formatTotal(runTotal(sets), settings.distanceUnit);
  const set = sets.find(({ doneAt }) => doneAt === null) ?? sets.at(-1);
  return set && isLoggable(set, exercise.metric) ? describeSet(set, exercise, settings) : null;
}

function EntryMenu({ entry, exercise, canMoveUp, canMoveDown, actions }: Props) {
  const menu = useMenu(`exercise-${entry.id}`);
  const item = (text: string, act: (() => void) | false | undefined) =>
    act && (
      <MenuItem
        key={text}
        onClick={() => {
          menu.hide();
          act();
        }}
      >
        {text}
      </MenuItem>
    );
  return (
    <>
      <IconButton aria-label={`Options for ${exercise.name}`} aria-haspopup="menu" onClick={menu.show}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        {[
          item("Do it after all", actions.unskip),
          item("Skip for today", actions.skip),
          item("Replace exercise", actions.replace),
          item("Move up", canMoveUp && (() => actions.move(-1))),
          item("Move down", canMoveDown && (() => actions.move(1))),
          item("Remove exercise", actions.remove),
        ]}
      </Menu>
    </>
  );
}

function SetList({ entry, exercise, settings, mode, selected, records, actions }: Props) {
  const isRun = isDistance(exercise);
  const done = entry.sets.filter((set) => set.doneAt !== null).length;
  // Before a run has begun, the switch above its fields decides what there is to fill in.
  const canAdd = !isRun || done > 0;
  const canRemove = entry.sets.length > 1 || done > 0;
  return (
    <Box sx={{ px: 1, pb: 1 }}>
      <Box component="ol" aria-label={isRun ? "Parts" : "Sets"} sx={{ m: 0, p: 0, listStyle: "none" }}>
        {entry.sets.map((set, i) => (
          <SetRow
            key={i}
            name={sentence(nameOfSet(exercise, i, entry.sets.length, mode))}
            number={i + 1}
            text={describeSet(set, exercise, settings)}
            note={isRun && isSteady(set) ? formatDistance(set.distanceM!, settings.distanceUnit) : undefined}
            isDone={set.doneAt !== null}
            isRecord={records.has(i)}
            isCurrent={selected === i}
            onSelect={() => actions.select(i)}
            onRemove={canRemove ? actions.removeSelected : undefined}
          />
        ))}
      </Box>
      {isRun && done > 1 && <RunTotalLine entry={entry} settings={settings} />}
      {canAdd && (
        <Button color="inherit" startIcon={<AddIcon />} onClick={actions.addSet} sx={{ px: 1.5 }}>
          {isRun ? "Add part" : "Add set"}
        </Button>
      )}
    </Box>
  );
}

/** What the parts add up to so far. */
function RunTotalLine({ entry, settings }: Pick<Props, "entry" | "settings">) {
  const total = runTotal(entry.sets);
  return (
    <Box sx={{ mx: 1.5, mt: 0.5, pt: 1, borderTop: 1, borderColor: "divider" }}>
      <Typography sx={{ typography: "numeralS" }}>{formatTotal(total, settings.distanceUnit)} in total</Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {formatAverage(total, settings.distanceUnit)}
      </Typography>
    </Box>
  );
}
