import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import type { Routine } from "@shared/schemas";
import { ExercisePicker } from "@/components/ExercisePicker";
import { EmptyState, Page } from "@/components/Page";
import { RoutineItems } from "@/components/RoutineItems";
import { newId } from "@/lib/editing";
import { useGoBack, useSheet } from "@/lib/hooks";
import { useNotify } from "@/lib/notify";
import { addItems, changeSets, MAX_ITEMS, moveTo, pageInApp, putBack, type RoutineItem } from "@/lib/routines";
import { useStore } from "@/lib/store";
import type { Saved } from "@/lib/training";

const NEW = "new";
const DEFAULT_NAME = "My routine";
const MAX_NAME = 80;

/** What another page may send along: where "Done" leads, as `?from=` or here. `draftId` is this page's own. */
interface RouterState {
  from?: string;
  draftId?: string;
}

/** Where the person came from, for when the browser has no step back. */
function useFrom(): string {
  const [params] = useSearchParams();
  const { state } = useLocation() as { state: RouterState | null };
  return pageInApp(state?.from) ?? pageInApp(params.get("from")) ?? "/";
}

/** The id for a routine that is still to be made. Kept with this step of the history, so a reload goes on with it. */
function useDraftId(): string {
  const { state, search } = useLocation() as { state: RouterState | null; search: string };
  const navigate = useNavigate();
  const [id] = useState(() => state?.draftId ?? newId());
  const isKept = state?.draftId === id;
  useEffect(() => {
    if (!isKept) void navigate({ search }, { replace: true, state: { ...state, draftId: id } });
  }, [isKept, id, navigate, search, state]);
  return id;
}

export function RoutineEditor() {
  const { id = NEW } = useParams();
  return id === NEW ? <NewRoutine /> : <ExistingRoutine key={id} id={id} />;
}

function NewRoutine() {
  return <Editor id={useDraftId()} isNew />;
}

function ExistingRoutine({ id }: { id: string }) {
  const { db, routines } = useStore();
  // The store hears about a routine a moment after it was made, so the database has the last word.
  const isGone = useLiveQuery(async () => !(await db.live("routine")).some((r) => r.id === id), [db, id]);
  const from = useFrom();
  if (routines.some((r) => r.id === id)) return <Editor id={id} isNew={false} />;
  if (!isGone) return null;
  return (
    <Page title="Edit routine" back={from}>
      <EmptyState
        title="This routine was deleted"
        action={
          <Button variant="contained" size="large" component={Link} to="/" replace>
            Go to Today
          </Button>
        }
      />
    </Page>
  );
}

/**
 * Reads and changes one routine. Every change is saved by itself, like in the rest of the app, so nothing is lost by
 * leaving. A new routine exists only while it has exercises, so leaving an empty one leaves nothing behind.
 */
function useRoutine(id: string, isNew: boolean) {
  const { routines, change } = useStore();
  const saved = routines.find((r) => r.id === id);
  const [typed, setTyped] = useState<string | null>(null);
  // Also here, so that an Undo offered earlier still uses the newest name.
  const newestName = useRef("");
  const rename = (name: string) => {
    setTyped(name);
    newestName.current = name.trim();
    if (saved) void change("routine", id, (current) => current && { ...current, name: name.trim() || DEFAULT_NAME });
  };
  const update = (changeItems: (items: RoutineItem[]) => RoutineItem[]) =>
    void change("routine", id, (current) => {
      if (!current && !isNew) return null;
      const items = changeItems(current?.items ?? []);
      if (isNew && items.length === 0) return null;
      const sort = Math.max(0, ...routines.map((r) => r.sort + 1));
      return { ...(current ?? { name: newestName.current || DEFAULT_NAME, sort }), items };
    });
  /** An emptied name was saved as the default one, so show that. */
  const finishName = () => saved && !typed?.trim() && setTyped(null);
  return { saved, items: saved?.items ?? [], name: typed ?? saved?.name ?? "", rename, finishName, update };
}

function Editor({ id, isNew }: { id: string; isNew: boolean }) {
  const { exerciseOf } = useStore();
  const from = useFrom();
  const goBack = useGoBack(from);
  const notify = useNotify();
  const picker = useSheet("add");
  const { saved, items, name, rename, finishName, update } = useRoutine(id, isNew);
  const { area, onRemoved } = useFocusAfterRemoval(items.length);

  const add = (exerciseIds: string[]) => {
    update((current) => addItems(current, exerciseIds, exerciseOf));
    picker.hide();
  };
  const remove = (item: RoutineItem, index: number) => {
    onRemoved(index);
    update((current) => current.filter((other) => other.id !== item.id));
    notify(`${exerciseOf(item.exerciseId).name} removed`, () => update((current) => putBack(current, item, index)));
  };
  const done = () => {
    if (!saved && name.trim()) notify("Nothing was saved, because the routine had no exercises.");
    goBack();
  };

  return (
    <Page
      title={isNew ? "New routine" : "Edit routine"}
      back={from}
      action={
        <Button variant="contained" color="tonal" onClick={done}>
          Done
        </Button>
      }
    >
      <NameField value={name} onChange={rename} onBlur={finishName} />
      <Box ref={area} sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "minmax(0, 1fr)" }}>
        {items.length === 0 ? (
          <EmptyState title="No exercises yet">Add what you want to do in one go.</EmptyState>
        ) : (
          <RoutineItems
            items={items}
            exerciseOf={exerciseOf}
            onMove={(itemId, placeOf) => update((current) => moveTo(current, itemId, placeOf))}
            onSets={(itemId, by) => update((current) => changeSets(current, itemId, by))}
            onRemove={remove}
          />
        )}
        <Button data-add size="large" variant="contained" color={items.length ? "tonal" : "primary"} startIcon={<AddIcon />} disabled={items.length >= MAX_ITEMS} onClick={picker.show}>
          Add exercises
        </Button>
      </Box>
      {items.length >= MAX_ITEMS && <Typography sx={{ color: "text.secondary" }}>A routine can have up to {MAX_ITEMS} exercises.</Typography>}
      {saved && <DeleteRoutine routine={saved} onDeleted={goBack} />}
      <ExercisePicker open={picker.open} onClose={picker.hide} onAdd={add} />
    </Page>
  );
}

function NameField({ value, onChange, onBlur }: { value: string; onChange(name: string): void; onBlur(): void }) {
  return (
    <TextField
      label="Name"
      placeholder="For example Push or Long run"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      sx={{ mb: 0.5 }}
      slotProps={{ htmlInput: { maxLength: MAX_NAME }, inputLabel: { shrink: true }, input: { sx: { bgcolor: "background.paper" } } }}
    />
  );
}

/** A removed row takes the focus with it. This hands it to the row that took its place, or else to "Add exercises". */
function useFocusAfterRemoval(count: number) {
  const area = useRef<HTMLDivElement>(null);
  const removedAt = useRef<number | null>(null);
  useEffect(() => {
    if (removedAt.current === null) return;
    const menus = area.current!.querySelectorAll<HTMLElement>('li [aria-haspopup="menu"]');
    const next = menus[Math.min(removedAt.current, count - 1)] ?? area.current!.querySelector<HTMLElement>("[data-add]");
    next?.focus({ preventScroll: true });
    removedAt.current = null;
  }, [count]);
  const onRemoved = (index: number) => {
    removedAt.current = index;
  };
  return { area, onRemoved };
}

function DeleteRoutine({ routine: { id, ...routine }, onDeleted }: { routine: Saved<Routine>; onDeleted(): void }) {
  const { change } = useStore();
  const notify = useNotify();
  const remove = async () => {
    onDeleted();
    await change("routine", id, () => null);
    notify(`${routine.name} deleted`, () => void change("routine", id, () => routine));
  };
  return (
    <Button color="error" onClick={() => void remove()} sx={{ justifySelf: "start", mt: 1.5 }}>
      Delete routine
    </Button>
  );
}
