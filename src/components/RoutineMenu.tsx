import MoreIcon from "@mui/icons-material/MoreVertRounded";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { useMenu } from "@/lib/hooks";
import { useNotify } from "@/lib/notify";
import { useStore } from "@/lib/store";
import type { Saved } from "@/lib/training";

/** Editing and deleting a routine from a list. `from` is the page with the list. */
export function RoutineMenu({ routine, from }: { routine: Saved<Routine>; from: string }) {
  const { change } = useStore();
  const notify = useNotify();
  const menu = useMenu(`routine-${routine.id}`);
  const remove = () => {
    const { id, ...data } = routine;
    menu.hide();
    void change("routine", id, () => null);
    notify(`${routine.name} deleted`, () => void change("routine", id, () => data));
  };
  return (
    <>
      <IconButton aria-label={`More for ${routine.name}`} aria-haspopup="menu" onClick={menu.show}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        {/* Replaces the menu's own step in the history, so that going back does not open it again. */}
        <MenuItem component={Link} to={`/routines/${routine.id}`} state={{ from }} replace>
          Edit
        </MenuItem>
        <MenuItem onClick={remove} sx={{ color: "error.main" }}>
          Delete
        </MenuItem>
      </Menu>
    </>
  );
}
