import type { Theme } from "@mui/material/styles";

export const WEEK_PATH = "/week";
/** Ready-made weeks: the question, the choices, and a preview of each. */
export const START_PATH = "/week/start";

/**
 * From here on the days of a week stand side by side. In em, so that someone with larger text keeps one day per row for
 * longer.
 */
export const COLUMNS = "@media (min-width: 62em)";

/** Marks today without changing the size of the row or column. */
export const todayEdge = { boxShadow: (theme: Theme) => `inset 0 0 0 2px ${theme.vars!.palette.primary.main}` };

/** For a switch that lies on the page itself: the theme's colour for it only stands out on a card. */
export const switchOnPage = { "& .MuiToggleButton-root:not(.Mui-selected)": { bgcolor: "background.paper" } } as const;
