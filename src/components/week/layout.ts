import type { Theme } from "@mui/material/styles";

export const WEEK_PATH = "/week";
/** The week that repeats. Without a plan: seven empty days to fill by hand. */
export const BUILD_PATH = `${WEEK_PATH}?scope=every`;
/** Every routine, to see, make, edit and delete. */
export const ROUTINES_PATH = "/routines";
/** Ready-made weeks: the question, the choices, and a preview of each. */
export const START_PATH = "/week/start";

/**
 * Use the space left after navigation and gutters. Larger text keeps one day per row for longer.
 */
export const COLUMNS = "@container week (min-width: 66rem)";

/** Marks today without changing the size of the row or column. */
export const todayEdge = { boxShadow: (theme: Theme) => `inset 0 0 0 2px ${theme.vars!.palette.primary.main}` };

/** For a switch that lies on the page itself: the theme's colour for it only stands out on a card. */
export const switchOnPage = { "& .MuiToggleButton-root:not(.Mui-selected)": { bgcolor: "background.paper" } } as const;
