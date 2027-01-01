import ButtonBase from "@mui/material/ButtonBase";
import type { ReactNode } from "react";
import { NavLink } from "react-router";

const ROW_HEIGHT = 72;

/** A row of a `Group` that opens something. On a wide screen the one that is open beside the list stays marked. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <li>
      <ButtonBase
        component={NavLink}
        to={to}
        sx={{
          position: "relative",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "flex-start",
          columnGap: 1.5,
          rowGap: 0.5,
          width: "100%",
          minHeight: ROW_HEIGHT,
          px: 2,
          py: 1.25,
          borderRadius: "inherit",
          textAlign: "left",
          color: "text.primary",
          "@media (hover: hover)": { "&:hover": { bgcolor: "action.hover" } },
          "&.active": { bgcolor: "tonal.main", color: "tonal.contrastText" },
          "&.active .MuiTypography-root": { color: "inherit" },
        }}
      >
        {children}
      </ButtonBase>
    </li>
  );
}
