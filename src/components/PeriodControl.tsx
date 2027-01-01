import EarlierIcon from "@mui/icons-material/ChevronLeftRounded";
import LaterIcon from "@mui/icons-material/ChevronRightRounded";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { PERIOD_KINDS, periodLabel, type PeriodKind } from "@/lib/periods";
import type { ChosenPeriod } from "@/lib/progress";
import { TOUCH_TARGET } from "@/theme";

const NAMES: Record<PeriodKind, string> = { week: "Week", month: "Month", year: "Year", all: "All" };

/** Which week, month or year the figures below are about. The choice is shared by all progress screens. */
export function PeriodControl({ chosen: { period, canGoBack, choose, step } }: { chosen: ChosenPeriod }) {
  const isAll = period.kind === "all";
  return (
    <Box sx={{ display: "grid", gap: 0.5 }}>
      <ToggleButtonGroup exclusive fullWidth value={period.kind} onChange={(_, kind: PeriodKind | null) => kind && choose(kind)} aria-label="Period" sx={{ "& .MuiToggleButton-root:not(.Mui-selected)": { bgcolor: "background.paper" } }}>
        {PERIOD_KINDS.map((kind) => (
          <ToggleButton key={kind} value={kind}>
            {NAMES[kind]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Box sx={{ display: "flex", alignItems: "center", minHeight: TOUCH_TARGET }}>
        {!isAll && (
          <IconButton aria-label={`Previous ${period.kind}`} disabled={!canGoBack} onClick={() => step(-1)}>
            <EarlierIcon />
          </IconButton>
        )}
        <Typography variant="h3" component="p" role="status" sx={{ flex: 1, textAlign: "center" }}>
          {periodLabel(period)}
        </Typography>
        {!isAll && (
          <IconButton aria-label={`Next ${period.kind}`} disabled={period.isCurrent} onClick={() => step(1)}>
            <LaterIcon />
          </IconButton>
        )}
      </Box>
    </Box>
  );
}
