import { useDraggable, useDroppable } from "@dnd-kit/core";
import DoneIcon from "@mui/icons-material/CheckCircleRounded";
import DragIcon from "@mui/icons-material/DragIndicatorRounded";
import EditIcon from "@mui/icons-material/EditOutlined";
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

const moveButtonId = ({ day, index }: Place) => `move-${day}-${index}`;
/** The id for the button of the menu, which also holds the move. */
export const menuButtonId = ({ day, index }: Place) => `session-menu-${day}-${index}`;

/** Puts the focus on what moves the session at this place: its own button, or the menu where there is no room for one. */
export function focusSession(place: Place): void {
  const ids = [moveButtonId(place), menuButtonId(place)];
  ids.map((id) => document.getElementById(id)).find((button) => button?.offsetParent)?.focus();
}

/** On a phone a session is lifted by holding it anywhere, so the handle only shows for those who use a keyboard. */
const handle = {
  flexShrink: 0,
  borderRadius: 2,
  color: "text.secondary",
  cursor: "grab",
  "&:not(.Mui-focusVisible)": { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" },
  "&.Mui-focusVisible": { alignSelf: "stretch", width: 48, minHeight: 48 },
  [COLUMNS]: { "&&": { position: "relative", alignSelf: "stretch", width: 28, height: "auto", minHeight: 48, clipPath: "none" } },
  "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
} as const;

const shape = { minHeight: 56, borderRadius: 2.5, bgcolor: "background.default" } as const;
const name = { fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" } as const;

interface Props {
  item: AgendaItem;
  title: string;
  detail?: string;
  editFrom?: string;
  /** False while something is dragged that cannot go to this day. */
  canDrop: boolean;
  menu?: ReactNode;
  onMove(place: Place): void;
}

/** One session of a day. What is done stays where it is and leads to the workout; the rest can be moved. */
export function SessionBlock({ item, title, ...props }: Props) {
  if (item.place) return <OpenBlock {...props} item={item} place={item.place} title={title} />;
  return (
    <ButtonBase
      component={Link}
      to={`/history/${item.workoutId}`}
      sx={{
        ...shape,
        justifyContent: "flex-start",
        gap: 1,
        width: "100%",
        px: 1.5,
        py: 1,
        textAlign: "left",
        bgcolor: "tonal.main",
        color: "tonal.contrastText",
        "@media (hover: hover)": { "&:hover": { bgcolor: "tonal.dark" } },
      }}
    >
      <DoneIcon fontSize="small" titleAccess="Done" />
      <Typography component="span" sx={name}>
        {title}
      </Typography>
    </ButtonBase>
  );
}

function OpenBlock({ item, place, title, detail, canDrop, menu, onMove, editFrom }: Props & { place: Place }) {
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
        position: "relative",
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
        [COLUMNS]: { flexDirection: "column", flexWrap: "nowrap", alignItems: "stretch", minHeight: 112, pt: 0.5 },
      }}
    >
      <Box sx={{ flex: "1 1 7.5rem", minWidth: 0, display: "flex", alignItems: "center", [COLUMNS]: { flexBasis: "auto", alignItems: "flex-start" } }}>
        {/* A real button: on any other element ButtonBase claims the Space key, and dragging by keyboard never starts. */}
        <ButtonBase
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={`Drag ${now}`}
          sx={handle}
        >
          <DragIcon fontSize="small" />
        </ButtonBase>
        {editFrom ? (
          <ButtonBase
            component={Link}
            draggable={false}
            to={`/routines/${item.routineId}`}
            state={{ from: editFrom }}
            aria-label={`Edit ${title} routine for all days`}
            sx={{ flex: 1, minWidth: 0, minHeight: 56, display: "flex", alignItems: "center", justifyContent: "flex-start", textAlign: "left", borderRadius: 2, "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } } }}
          >
            <SessionName title={title} detail={isOpen ? "Still open" : detail} editable />
          </ButtonBase>
        ) : (
          <SessionName title={title} detail={detail} />
        )}
      </Box>
      <Box sx={{ flexShrink: 0, ml: "auto", display: "flex", alignItems: "center", [COLUMNS]: { ml: 0, justifyContent: "space-between", px: 0.5 } }}>
        <Button id={moveButtonId(place)} aria-label={`Move ${now}`} onClick={() => onMove(place)} sx={{ minWidth: 48, px: 1.5, ...(!!menu && { display: "none", [COLUMNS]: { display: "inline-flex" } }) }}>
          Move
        </Button>
        {menu}
      </Box>
    </Box>
  );
}

function SessionName({ title, detail, editable }: { title: string; detail?: string; editable?: boolean }) {
  return (
    <Box sx={{ minWidth: 0, py: 0.75, pr: 0.75, pl: 1.5, [COLUMNS]: { pl: 0.25 } }}>
      <Typography component="h3" sx={name}>
        {title}
        {editable && <EditIcon sx={{ color: "text.secondary", ml: 0.5, fontSize: 15, verticalAlign: "text-bottom", display: "none", [COLUMNS]: { display: "inline-block" } }} />}
      </Typography>
      {detail && (
        <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>
          {detail}
        </Typography>
      )}
    </Box>
  );
}
