import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type Announcements, type DragEndEvent, type Modifier, type UniqueIdentifier } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import AddIcon from "@mui/icons-material/AddRounded";
import DragIcon from "@mui/icons-material/DragIndicatorRounded";
import MoreIcon from "@mui/icons-material/MoreVertRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { Exercise } from "@shared/schemas";
import { useMenu } from "@/lib/hooks";
import { countWord, MAX_SETS, moveTo, type RoutineItem } from "@/lib/routines";
import { Announcement } from "./Announcement";
import { Group } from "./Group";

/** Far enough to tell a drag from a tap on the handle, in px. */
const DRAG_STARTS_AFTER = 4;
const MIN_ROW_HEIGHT = 72;
/** Room for a word such as "Dumbbell". Grows with the text size. */
const NAME_MIN_WIDTH = "6.5rem";

const onlyUpAndDown: Modifier = ({ transform }) => ({ ...transform, x: 0 });

interface Props {
  items: RoutineItem[];
  exerciseOf(id: string): Exercise;
  onMove(itemId: string, placeOf: string): void;
  onSets(itemId: string, by: number): void;
  onRemove(item: RoutineItem, index: number): void;
}

/**
 * The exercises of a routine, one row each. The order changes by dragging the handle, with the arrow keys after Space
 * on the handle, or from the menu.
 */
export function RoutineItems({ items: saved, exerciseOf, onMove, onSets, onRemove }: Props) {
  const { items, move } = useInstantMove(saved, onMove);
  const [said, setSaid] = useState("");
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: DRAG_STARTS_AFTER } }),
    useSensor(TouchSensor, { activationConstraint: { distance: DRAG_STARTS_AFTER } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(({ id }) => id);
  const nameOf = (id: UniqueIdentifier) => exerciseOf(items.find((item) => item.id === id)?.exerciseId ?? "").name;
  const drop = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id) move(String(active.id), String(over.id));
  };
  const moveBy = (index: number, by: -1 | 1) => {
    move(ids[index]!, ids[index + by]!);
    setSaid(`${nameOf(ids[index]!)} is now ${index + by + 1} of ${ids.length}.`);
  };
  return (
    <Box>
      <Announcement>{said}</Announcement>
      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[onlyUpAndDown]} onDragEnd={drop} accessibility={spoken(ids, nameOf)}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <Group label="Exercises in order">
            {items.map((item, i) => (
              <Row
                key={item.id}
                item={item}
                exercise={exerciseOf(item.exerciseId)}
                onSets={(by) => onSets(item.id, by)}
                onUp={i > 0 ? () => moveBy(i, -1) : null}
                onDown={i < items.length - 1 ? () => moveBy(i, 1) : null}
                onRemove={() => onRemove(item, i)}
              />
            ))}
          </Group>
        </SortableContext>
      </DndContext>
    </Box>
  );
}

/** What a screen reader says during a move, with names and places instead of ids. */
function spoken(ids: string[], nameOf: (id: UniqueIdentifier) => string): { announcements: Announcements; screenReaderInstructions: { draggable: string } } {
  const at = (id: UniqueIdentifier) => `${ids.indexOf(String(id)) + 1} of ${ids.length}`;
  // Worded alike, because the library reports the row's own place right after the start, which would cut off other words.
  const holding = (id: UniqueIdentifier, place: UniqueIdentifier) => `Holding ${nameOf(id)}, ${at(place)}.`;
  return {
    screenReaderInstructions: { draggable: "Press Space to pick up, the arrow keys to move, Space again to put down, or Escape to cancel." },
    announcements: {
      onDragStart: ({ active }) => holding(active.id, active.id),
      onDragOver: ({ active, over }) => (over ? holding(active.id, over.id) : undefined),
      onDragEnd: ({ active, over }) => `Put down ${nameOf(active.id)} at ${at((over ?? active).id)}.`,
      onDragCancel: ({ active }) => `${nameOf(active.id)} stays at ${at(active.id)}.`,
    },
  };
}

/** Shows a new order at once. The store follows a moment later, and until then the row would jump back. */
function useInstantMove(saved: RoutineItem[], onMove: Props["onMove"]) {
  const [moved, setMoved] = useState<{ from: RoutineItem[]; to: RoutineItem[] } | null>(null);
  const move = (itemId: string, placeOf: string) => {
    setMoved({ from: saved, to: moveTo(saved, itemId, placeOf) });
    onMove(itemId, placeOf);
  };
  return { items: moved?.from === saved ? moved.to : saved, move };
}

interface RowProps {
  item: RoutineItem;
  exercise: Exercise;
  onSets(by: number): void;
  /** Null at the top. */
  onUp: (() => void) | null;
  /** Null at the bottom. */
  onDown: (() => void) | null;
  onRemove(): void;
}

function Row({ item, exercise, onSets, onUp, onDown, onRemove }: RowProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <Box
      component="li"
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      sx={{
        display: "flex",
        // With large text the controls move below the name instead of squeezing it.
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "flex-end",
        minHeight: MIN_ROW_HEIGHT,
        // Twice, to win over the look that the group gives its rows.
        "&&": isDragging ? { position: "relative", zIndex: 1, borderRadius: 3, bgcolor: "surface.sheet", boxShadow: 6, outline: "2px solid", outlineColor: "primary.main" } : {},
      }}
    >
      <IconButton
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move ${exercise.name}`}
        // Without this a finger on the handle would scroll the page instead.
        sx={{ flexShrink: 0, touchAction: "none", cursor: isDragging ? "grabbing" : "grab" }}
      >
        <DragIcon />
      </IconButton>
      <Typography variant="h3" component="h2" sx={{ flex: "1 1 0", minWidth: NAME_MIN_WIDTH, py: 1, pr: 1, overflowWrap: "anywhere" }}>
        {exercise.name}
      </Typography>
      <SetsControl exercise={exercise} count={item.sets} onChange={onSets} />
      <RowMenu itemId={item.id} name={exercise.name} onUp={onUp} onDown={onDown} onRemove={onRemove} />
    </Box>
  );
}

/** "− 3 sets +" in one quiet pill. */
function SetsControl({ exercise, count, onChange }: { exercise: Exercise; count: number; onChange(by: number): void }) {
  const word = countWord(exercise, count);
  const many = countWord(exercise, MAX_SETS);
  return (
    <Box role="group" aria-label={`Number of ${many} of ${exercise.name}`} sx={{ display: "flex", alignItems: "center", flexShrink: 0, my: 1, borderRadius: 999, bgcolor: "surface.control" }}>
      <IconButton aria-label={`Fewer ${many} of ${exercise.name}`} disabled={count === 1} onClick={() => onChange(-1)}>
        <RemoveIcon fontSize="small" />
      </IconButton>
      <Box role="status" sx={{ minWidth: 28, textAlign: "center" }}>
        <Typography variant="numeralS" component="span" sx={{ display: "block", lineHeight: 1.1 }}>
          {count}
        </Typography>{" "}
        <Box component="span" sx={{ display: "block", fontSize: "0.75rem", lineHeight: 1.2, color: "text.secondary" }}>
          {word}
        </Box>
      </Box>
      <IconButton aria-label={`More ${many} of ${exercise.name}`} disabled={count === MAX_SETS} onClick={() => onChange(1)}>
        <AddIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

function RowMenu({ itemId, name, onUp, onDown, onRemove }: { itemId: string; name: string } & Pick<RowProps, "onUp" | "onDown" | "onRemove">) {
  const menu = useMenu(`options-${itemId}`);
  const choose = (action: () => void) => () => {
    menu.hide();
    action();
  };
  return (
    <>
      <IconButton aria-label={`Options for ${name}`} aria-haspopup="menu" onClick={menu.show} sx={{ flexShrink: 0 }}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        {onUp && <MenuItem onClick={choose(onUp)}>Move up</MenuItem>}
        {onDown && <MenuItem onClick={choose(onDown)}>Move down</MenuItem>}
        <MenuItem onClick={choose(onRemove)}>Remove exercise</MenuItem>
      </Menu>
    </>
  );
}
