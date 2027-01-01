import AddIcon from "@mui/icons-material/AddRounded";
import BackIcon from "@mui/icons-material/ArrowBackRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import ClearIcon from "@mui/icons-material/CloseRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Exercise } from "@shared/schemas";
import { useSheet } from "@/lib/hooks";
import { searchExercises } from "@/lib/search";
import { useStore } from "@/lib/store";
import { trainedExercises, type Saved } from "@/lib/training";
import { WIDE } from "@/theme";
import { Announcement } from "./Announcement";
import { CreateExercise } from "./CreateExercise";
import { Group } from "./Group";

/** The dataset's anatomy terms, grouped the way people plan training. */
const GROUPS: Record<string, string[]> = {
  Cardio: ["cardio"],
  Chest: ["chest"],
  Back: ["lats", "middle back", "lower back", "traps"],
  Legs: ["quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors"],
  Shoulders: ["shoulders", "neck"],
  Arms: ["biceps", "triceps", "forearms"],
  Core: ["abdominals"],
};
const groupOf = (muscle: string) => Object.keys(GROUPS).find((name) => GROUPS[name]!.includes(muscle)) ?? null;

/** Nobody scrolls through 900 rows; searching is quicker, and a short list keeps typing smooth. */
const MAX_ROWS = 60;
/** A row or two more than fits on a phone, so that what comes after it is still found by scrolling. */
const MAX_RECENT = 8;
/** With the keyboard open on a small phone every pixel goes to the results. */
const SHORT_SCREEN = "@media (max-height: 480px)";

const CHIPS_FADE = 40;

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
function describe({ muscle, equipment }: Exercise): string {
  return [muscle, equipment].filter((part) => part && part !== "none" && part !== "other").map(sentence).join(" · ");
}
const countExercises = (count: number) => `${count} ${count === 1 ? "exercise" : "exercises"}`;

interface AddProps {
  mode?: "add";
  /** Called with the chosen ids, in the order they were tapped. */
  onAdd(exerciseIds: string[]): void;
}
interface ReplaceProps {
  /** One tap chooses, for putting another exercise in the place of one. */
  mode: "replace";
  onPick(exerciseId: string): void;
  /** The exercise to replace. The list then opens on others for the same part of the body. */
  insteadOf?: string;
}
type Task = (AddProps | ReplaceProps) & { onClose(): void };

export function ExercisePicker({ open, ...task }: Task & { open: boolean }) {
  const isWide = useMediaQuery((theme) => theme.breakpoints.up(WIDE));
  return (
    <Dialog
      open={open}
      onClose={task.onClose}
      fullScreen={!isWide}
      fullWidth
      maxWidth="sm"
      aria-labelledby="picker-title"
      slotProps={{ paper: { sx: { bgcolor: "background.default", ...(isWide && { height: "80dvh", border: 1, borderColor: "divider" }) } } }}
    >
      <PickerContent task={task} isWide={isWide} />
    </Dialog>
  );
}

/** What the list shows. `kept` are the ones chosen before it last changed, so a tap never moves the rows. */
interface View {
  query: string;
  group: string | null;
  kept: string[];
}

function PickerContent({ task, isWide }: { task: Task; isWide: boolean }) {
  const { exerciseOf } = useStore();
  const isReplacing = task.mode === "replace";
  const replaced = isReplacing ? task.insteadOf : undefined;
  const [chosen, setChosen] = useState<string[]>([]);
  const [view, setView] = useState<View>(() => ({ query: "", group: replaced ? groupOf(exerciseOf(replaced).muscle) : null, kept: [] }));
  const create = useSheet("create-exercise");

  const change = (part: Partial<View>) => setView({ ...view, kept: chosen, ...part });
  const tap = (id: string) => {
    if (isReplacing) task.onPick(id);
    else setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);
  };
  const created = (id: string) => {
    if (isReplacing) return task.onPick(id);
    create.hide();
    setChosen([...chosen, id]);
    setView({ query: "", group: null, kept: [...chosen, id] });
  };

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1, pt: "max(8px, env(safe-area-inset-top))" }}>
        <IconButton aria-label="Back" onClick={task.onClose}>
          <BackIcon />
        </IconButton>
        <Typography id="picker-title" variant="h2">
          {isReplacing ? "Replace exercise" : "Add exercises"}
        </Typography>
      </Box>
      <SearchField value={view.query} onChange={(query) => change({ query })} isWide={isWide} />
      <GroupFilter value={view.group} onChange={(group) => change({ group })} />
      <Results view={view} without={replaced} chosen={isReplacing ? null : chosen} onTap={tap} onShowAll={() => change({ group: null })} onCreate={create.show} />
      {!isReplacing && <AddBar count={chosen.length} onAdd={() => task.onAdd(chosen)} />}
      <CreateExercise open={create.open} name={view.query.trim()} onClose={create.hide} onCreated={created} />
    </>
  );
}

function SearchField({ value, onChange, isWide }: { value: string; onChange(value: string): void; isWide: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <TextField
      autoFocus={isWide}
      inputRef={input}
      placeholder="Search, for example bench or run"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      // Typing again after adding something starts a new search.
      onFocus={(e) => e.target.select()}
      // "Search" on a phone's keyboard puts the keyboard away, which leaves more room for the results.
      onKeyDown={(e) => e.key === "Enter" && !isWide && input.current?.blur()}
      sx={{ mx: 2, mt: 1 }}
      slotProps={{
        htmlInput: { role: "searchbox", "aria-label": "Search exercises", enterKeyHint: "search", autoCapitalize: "none", autoCorrect: "off", spellCheck: false },
        input: {
          sx: { borderRadius: 999, bgcolor: "background.paper", pr: 0.5 },
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
          endAdornment: value && (
            <IconButton aria-label="Clear search" onClick={clear}>
              <ClearIcon />
            </IconButton>
          ),
        },
      }}
    />
  );
}

function GroupFilter({ value, onChange }: { value: string | null; onChange(group: string | null): void }) {
  return (
    <Box
      role="group"
      aria-label="Part of the body"
      sx={{
        display: "flex",
        flexWrap: { [WIDE]: "wrap" },
        flexShrink: 0,
        gap: 1,
        pl: 2,
        pr: { xs: `${CHIPS_FADE}px`, [WIDE]: 2 },
        py: 1.5,
        overflowX: "auto",
        scrollbarWidth: "none",
        // Shows that there are more to the side, also when the edge falls between two chips.
        maskImage: { xs: `linear-gradient(to left, transparent, black ${CHIPS_FADE}px)`, [WIDE]: "none" },
        // A chosen filter stays in sight: hidden, it would look as if exercises were missing.
        [SHORT_SCREEN]: { display: value ? undefined : "none" },
      }}
    >
      {Object.keys(GROUPS).map((name) => {
        const isOn = value === name;
        return (
          <Chip
            key={name}
            label={name}
            icon={isOn ? <CheckIcon /> : undefined}
            onClick={() => onChange(isOn ? null : name)}
            aria-pressed={isOn}
            color={isOn ? "tonal" : "default"}
            variant={isOn ? "filled" : "outlined"}
            sx={{ flexShrink: 0 }}
          />
        );
      })}
    </Box>
  );
}

interface Found {
  sections: { title: string | null; rows: Saved<Exercise>[] }[];
  /** How many more there are than the list shows. */
  hidden: number;
  count: number;
}

/** The exercises to list: for a search the matches, otherwise what was chosen, what was done lately, and the rest. */
function useFound({ query, group, kept }: View, without: string | undefined): Found {
  const { exercises, finished } = useStore();
  const search = useDeferredValue(query);
  // What someone already trains is what they most likely want again.
  const ordered = useMemo(() => {
    const byId = new Map(exercises.map((e) => [e.id, e]));
    const trained = trainedExercises(finished).flatMap(({ exerciseId }) => byId.get(exerciseId) ?? []);
    return { trained, all: [...new Set([...trained, ...exercises])] };
  }, [exercises, finished]);
  return useMemo(() => {
    const isIn = (e: Saved<Exercise>) => e.id !== without && (!group || GROUPS[group]!.includes(e.muscle));
    const all = ordered.all.filter(isIn);
    if (search.trim()) {
      const matches = searchExercises(all, search);
      return { sections: [{ title: null, rows: matches.slice(0, MAX_ROWS) }], hidden: Math.max(0, matches.length - MAX_ROWS), count: matches.length };
    }
    const chosen = ordered.all.filter((e) => kept.includes(e.id));
    const recent = ordered.trained.filter((e) => isIn(e) && !chosen.includes(e)).slice(0, MAX_RECENT);
    const above = new Set([...chosen, ...recent]);
    const others = all.filter((e) => !above.has(e));
    const sections = [
      { title: "Chosen", rows: chosen },
      { title: "Done lately", rows: recent },
      { title: above.size > 0 ? "More exercises" : null, rows: others.slice(0, MAX_ROWS) },
    ];
    return { sections: sections.filter(({ rows }) => rows.length > 0), hidden: Math.max(0, others.length - MAX_ROWS), count: all.length };
  }, [ordered, group, kept, search, without]);
}

interface ResultsProps {
  view: View;
  without: string | undefined;
  /** Null when one tap is enough, so nothing stays chosen. */
  chosen: string[] | null;
  onTap(id: string): void;
  /** Takes the filter off. */
  onShowAll(): void;
  onCreate(): void;
}

function Results({ view, without, chosen, onTap, onShowAll, onCreate }: ResultsProps) {
  const { sections, hidden, count } = useFound(view, without);
  const list = useRef<HTMLDivElement>(null);
  const query = view.query.trim();
  useEffect(() => {
    list.current!.scrollTop = 0;
  }, [query, view.group]);
  return (
    <Box ref={list} sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 2, pt: 0.5, pb: "max(16px, env(safe-area-inset-bottom))", display: "grid", alignContent: "start", gap: 2, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <Announcement>{query && `${countExercises(count)} found`}</Announcement>
      {sections.map(({ title, rows }) => (
        <Box key={title} component="section" aria-label={title ?? "Exercises"}>
          {title && (
            <Typography variant="body2" component="h3" sx={{ mb: 1, fontWeight: 600, color: "text.secondary" }}>
              {title}
            </Typography>
          )}
          <Group>
            {rows.map((exercise) => (
              <ExerciseRow key={exercise.id} exercise={exercise} place={chosen && chosen.indexOf(exercise.id) + 1} onTap={() => onTap(exercise.id)} />
            ))}
          </Group>
        </Box>
      ))}
      {count === 0 && (
        <Typography sx={{ pt: 2, color: "text.secondary" }}>{view.group ? `Nothing in ${view.group} matches.` : "Nothing matches. You can add it yourself."}</Typography>
      )}
      {count === 0 && view.group && (
        <Button variant="contained" onClick={onShowAll} sx={{ justifySelf: "start" }}>
          Search all exercises
        </Button>
      )}
      {hidden > 0 && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {hidden} more. Search to find them.
        </Typography>
      )}
      <Button startIcon={<AddIcon />} variant={count === 0 && !view.group ? "contained" : "text"} onClick={onCreate} sx={{ justifySelf: "start", maxWidth: "100%", overflowWrap: "anywhere" }}>
        {query ? `Create “${query}”` : "Create your own exercise"}
      </Button>
    </Box>
  );
}

interface RowProps {
  exercise: Saved<Exercise>;
  /** Its place among the chosen ones, from 1. 0 when it is not chosen, null when rows cannot be chosen. */
  place: number | null;
  onTap(): void;
}

function ExerciseRow({ exercise, place, onTap }: RowProps) {
  const isChosen = !!place;
  const about = describe(exercise);
  return (
    <li>
      <ButtonBase
        onClick={onTap}
        aria-pressed={place === null ? undefined : isChosen}
        sx={{
          width: "100%",
          minHeight: 64,
          px: 2,
          py: 1,
          gap: 2,
          justifyContent: "space-between",
          textAlign: "left",
          borderRadius: "inherit",
          ...(isChosen && { bgcolor: "tonal.main", color: "tonal.contrastText" }),
          "@media (hover: hover)": { "&:hover": { bgcolor: isChosen ? "tonal.dark" : "action.hover" } },
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h3" component="span" sx={{ display: "block", overflowWrap: "anywhere" }}>
            {exercise.name}
          </Typography>
          {about && (
            <Typography variant="body2" component="span" sx={{ display: "block", color: isChosen ? "inherit" : "text.secondary" }}>
              {about}
            </Typography>
          )}
        </Box>
        {place !== null && <PlaceMark place={place} />}
      </ButtonBase>
    </li>
  );
}

/** An empty ring, or the place in the order of choosing, which is the order they are added in. */
function PlaceMark({ place }: { place: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        minWidth: 28,
        height: 28,
        borderRadius: 999,
        fontSize: "0.875rem",
        fontWeight: 700,
        ...(place ? { bgcolor: "primary.main", color: "primary.contrastText" } : { border: "1.5px solid", borderColor: "surface.outlineStrong" }),
      }}
    >
      {place || null}
    </Box>
  );
}

/** Always there, so that nothing slides under the thumb when the first exercise is chosen. */
function AddBar({ count, onAdd }: { count: number; onAdd(): void }) {
  return (
    <Box sx={{ px: 2, pt: 1.5, pb: "max(12px, env(safe-area-inset-bottom))", borderTop: 1, borderColor: "divider", bgcolor: "surface.nav", [SHORT_SCREEN]: { py: 0.5 } }}>
      <Button fullWidth size="large" variant="contained" disabled={count === 0} onClick={onAdd}>
        {count === 0 ? "Choose exercises" : `Add ${countExercises(count)}`}
      </Button>
    </Box>
  );
}
