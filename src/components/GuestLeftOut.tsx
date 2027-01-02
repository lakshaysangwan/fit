import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useEffect, useState } from "react";
import { canBeGuest, deleteKeptGuest, guestSummary, keepGuest, moveGuestData, readGuest, unkeepGuest, type GuestSummary } from "@/lib/guest";
import { useSheet } from "@/lib/hooks";
import { useNotify } from "@/lib/notify";
import { useStore } from "@/lib/store";
import { ConfirmDialog } from "./ConfirmDialog";
import { Row } from "./SettingsRow";

/** For someone signed in on a phone that still has guest workouts they once left out of their account. */
export function GuestLeftOut() {
  const { user, db, sync } = useStore();
  const notify = useNotify();
  const confirm = useSheet("delete-left-out");
  const confirmAdd = useSheet("add-left-out");
  const [isHere, setHere] = useState(() => canBeGuest() && readGuest()?.state === "kept");
  const [summary, setSummary] = useState<GuestSummary>();
  const [isBusy, setBusy] = useState(false);
  useEffect(() => {
    if (isHere) void guestSummary(db).then(setSummary, () => undefined);
  }, [db, isHere]);
  if (!isHere || !summary?.contents) return null;
  const add = async () => {
    confirmAdd.hide();
    setBusy(true);
    unkeepGuest();
    try {
      await moveGuestData(db);
      setHere(false);
      notify("Your guest workouts are in your account now.");
      sync.now();
    } catch {
      keepGuest();
      notify("Could not add them. They are still safe on this phone.");
    }
    setBusy(false);
  };
  const remove = async () => {
    try {
      await deleteKeptGuest();
      setHere(false);
      notify("Your guest workouts were deleted.");
    } catch {
      notify("Could not delete them. Try again.");
    }
    confirm.hide();
  };
  return (
    <Row label="Guest workouts on this phone" hint={`${summary.contents}, not in your account. Adding them replaces nothing.`}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Button color="error" variant="outlined" aria-label="Delete guest workouts" onClick={confirm.show}>
          Delete
        </Button>
        <Button variant="contained" color="tonal" aria-label="Add guest workouts to my account" loading={isBusy} onClick={confirmAdd.show}>
          Add
        </Button>
      </Box>
      <ConfirmDialog
        open={confirmAdd.open}
        title="Add your guest workouts?"
        text={`Add ${summary.contents} from this phone to ${user.email}?`}
        confirm="Add to my account"
        cancel="Leave them out"
        onConfirm={() => void add()}
        onCancel={confirmAdd.hide}
      />
      <ConfirmDialog
        open={confirm.open}
        title="Delete the guest workouts?"
        text={`This deletes ${summary.contents} from this phone. There is no copy anywhere else, and it cannot be undone. Your account stays as it is.`}
        confirm="Delete them"
        cancel="Keep them"
        onConfirm={() => void remove()}
        onCancel={confirm.hide}
      />
    </Row>
  );
}
