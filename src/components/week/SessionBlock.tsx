import { useDraggable, useDroppable } from "@dnd-kit/core";
import DoneIcon from "@mui/icons-material/CheckCircleRounded";
import DragIcon from "@mui/icons-material/DragIndicatorRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { AgendaItem, Place } from "@/lib/week";
import { dayName } from "@/lib/weekText";
import { COLUMNS } from "./layout";
import type { Dragged } from "./WeekDnd";

/** The focus follows a moved session by this id. */
export const moveButtonId = ({ day, index }: Place) => `move-${day}-${index}`;

const shape = { minHeight: 56, borderRadius: 3, bgcolor: "surface.control" } as const;
const name = { fontWeight: 600, overflowWrap: "anywhere" } as const;

interface Props {
  item: AgendaItem;
  title: string;
  detail?: string;
  /** False while something is dragged that cannot go to this day. */
  canDrop: boolean;
  menu?: ReactNode;
  onMove(place: Place): void;
}

/** One session of a day. What is done stays where it is and leads to the workout; the rest can be moved. */
export function SessionBlock({ item, title, ...props }: Props) {
  if (item.place) return <OpenBlock {...props} item={item} place={item.place} title={title} />;
  return (
    <ButtonBase component={Link} to={`/history/${item.workoutId}`} sx={{ ...shape, display: "flex", justifyContent: "flex-start", gap: 1, width: "100%", px: 1, py: 0.75, textAlign: "left" }}>
      <DoneIcon color="primary" titleAccess="Done" />
      <Typography component="span" sx={name}>
        {title}
      </Typography>
    </ButtonBase>
  );
}

function OpenBlock({ item, place, title, detail, canDrop, menu, onMove }: Props & { place: Place }) {
  const data: Dragged = { from: place, routineId: item.routineId ?? "", name: title };
  const { attributes, listeners, isDragging, setNodeRef, setActivatorNodeRef } = useDraggable({ id: `session:${item.key}`, data });
  const { isOver, setNodeRef: setDropRef } = useDroppable({ id: `on:${item.key}`, data: { to: place }, disabled: !canDrop });
  const isOpen = item.status === "missed";
  const now = `${title}, now on ${dayName(place.day)}`;
  return (
    <Box
      ref={(node: HTMLElement | null) => {
        setNodeRef(node);
        setDropRef(node);
      }}
      {...listeners}
      sx={{
        ...shape,
        display: "flex",
        // With very large text the buttons go below the name instead of squeezing it.
        flexWrap: "wrap",
        alignItems: "center",
        opacity: isDragging ? 0.4 : 1,
        cursor: "grab",
        userSelect: "none",
        WebkitTouchCallout: "none",
        touchAction: "manipulation",
        ...(isOpen && { border: "1.5px dashed", borderColor: "surface.outlineStrong" }),
        // Where a dropped session will go: in front of this one.
        ...(isOver && !isDragging && { boxShadow: (theme) => `0 -3px 0 ${theme.vars!.palette.primary.main}` }),
        [COLUMNS]: { flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch", minHeight: 88 },
      }}
    >
      <Box sx={{ flex: "1 1 8rem", minWidth: 0, display: "flex", alignItems: "center", [COLUMNS]: { flexBasis: "auto", alignItems: "flex-start" } }}>
        {/* A real button: on any other element ButtonBase claims the Space key, and dragging by keyboard never starts. */}
        <ButtonBase
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={`Drag ${now}`}
          sx={{ alignSelf: "stretch", flexShrink: 0, width: 28, minHeight: 48, borderRadius: 2, color: "text.secondary", cursor: "grab" }}
        >
          <DragIcon fontSize="small" />
        </ButtonBase>
        <Box sx={{ minWidth: 0, py: 1, pr: 1 }}>
          <Typography component="h3" sx={{ ...name, lineHeight: 1.3, [COLUMNS]: { pt: 0.75 } }}>
            {title}
          </Typography>
          {(isOpen || detail) && (
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {isOpen ? "Still open" : detail}
            </Typography>
          )}
        </Box>
      </Box>
      <Box sx={{ flexShrink: 0, ml: "auto", display: "flex", alignItems: "center" }}>
        <Button id={moveButtonId(place)} color="inherit" aria-label={`Move ${now}`} onClick={() => onMove(place)} sx={{ minWidth: 48, px: 1 }}>
          Move
        </Button>
        {menu}
      </Box>
    </Box>
  );
}
