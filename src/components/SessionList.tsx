import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { formatEfforts, type Units } from "@/lib/figures";
import type { Training } from "@/lib/progress";
import type { Session } from "@/lib/totals";
import { Group } from "./Group";
import { Section } from "./Page";
import { RecordMark } from "./RecordMark";
import { RowLink } from "./RowLink";

const FIRST_SHOWN = 10;

interface Props {
  title: string;
  /** Newest first. */
  sessions: Session[];
  records: Training["records"];
  units: Units;
  /** Adds which exercise it was, for a list that mixes several. */
  nameOf?: (session: Session) => string;
}

/** Every time something was done, the latest ten first. */
export function SessionList({ title, sessions, records, units, nameOf }: Props) {
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? sessions : sessions.slice(0, FIRST_SHOWN);
  return (
    <Section title={title}>
      <Group>
        {shown.map((session) => (
          <RowLink key={`${session.workout.id} ${session.exerciseId}`} to={`/history/${session.workout.id}`}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h3" component="p">
                {formatDay(session.at)}
                {nameOf && ` · ${nameOf(session)}`}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {formatEfforts(session.efforts, session.metric, units)}
              </Typography>
            </Box>
            {records.get(session.workout.id)?.some(({ exerciseId }) => exerciseId === session.exerciseId) && <RecordMark />}
          </RowLink>
        ))}
      </Group>
      {shown.length < sessions.length && <Button onClick={() => setShowsAll(true)}>Show all {sessions.length}</Button>}
    </Section>
  );
}
