import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import { ScreenReaderText } from "./ScreenReaderText";

/** A small trophy beside the workout or exercise that set a record. */
export function RecordMark() {
  return (
    <>
      <TrophyIcon sx={{ flexShrink: 0, fontSize: "1.25rem", color: "record.text" }} />
      <ScreenReaderText>New record</ScreenReaderText>
    </>
  );
}
