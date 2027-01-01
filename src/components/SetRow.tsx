import CheckIcon from "@mui/icons-material/CheckCircleRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import CircleIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { TOUCH_TARGET } from "@/theme";

interface Props {
  /** "Set 2" */
  name: string;
  number: number;
  /** "80 kg × 5" */
  text: string;
  /** Shown at the end of the row, such as the distance of a part. */
  note?: string;
  isDone: boolean;
  isRecord: boolean;
  isCurrent: boolean;
  onSelect(): void;
  /** Left out when there is nothing to remove. */
  onRemove?(): void;
}

/** One set in the list. The current one has a green edge, and the button to take it out. */
export function SetRow({ name, number, text, note, isDone, isRecord, isCurrent, onSelect, onRemove }: Props) {
  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        alignItems: "center",
        borderRadius: 3,
        color: isDone || isCurrent ? "text.primary" : "text.secondary",
        boxShadow: isCurrent ? (theme) => `inset 0 0 0 2px ${theme.vars!.palette.primary.main}` : undefined,
      }}
    >
      <ButtonBase
        onClick={onSelect}
        aria-current={isCurrent || undefined}
        aria-label={`${[name, text, note].filter(Boolean).join(", ")}, ${isDone ? "done" : "to do"}${isRecord ? ", record" : ""}`}
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: TOUCH_TARGET,
          px: 1.5,
          gap: 1.5,
          borderRadius: 3,
          justifyContent: "flex-start",
          textAlign: "left",
          "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
          "&.Mui-focusVisible": { outlineOffset: -3 },
        }}
      >
        {isDone ? <CheckIcon color="primary" /> : <CircleIcon sx={{ color: "surface.outlineStrong" }} />}
        <Box component="span" sx={{ minWidth: 16, color: "text.secondary" }}>
          {number}
        </Box>
        <Box component="span" sx={{ flex: 1, minWidth: 0, typography: "numeralS" }}>
          {text}
        </Box>
        {note && (
          // On a phone the current row has no room for it, and the panel below shows the same.
          <Box component="span" sx={{ display: { xs: isCurrent ? "none" : "inline", sm: "inline" }, flexShrink: 0, color: "text.secondary" }}>
            {note}
          </Box>
        )}
        {isRecord && <RecordMark isShort={isCurrent} />}
      </ButtonBase>
      {isCurrent && onRemove && (
        <IconButton aria-label={`Remove ${name.toLowerCase()}`} onClick={onRemove}>
          <DeleteIcon />
        </IconButton>
      )}
    </Box>
  );
}

/** Short when the button to remove the set needs the room. The row's label says it in full. */
const RecordMark = ({ isShort }: { isShort: boolean }) => (
  <Box component="span" sx={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.25, borderRadius: 3, fontSize: "0.875rem", fontWeight: 600, bgcolor: "record.soft", color: "record.onSoft" }}>
    <TrophyIcon sx={{ fontSize: "1rem" }} />
    {!isShort && "Record"}
  </Box>
);
