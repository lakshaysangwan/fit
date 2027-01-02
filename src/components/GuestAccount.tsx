import Button from "@mui/material/Button";
import { Link } from "react-router";
import { forgetGuest } from "@/lib/guest";
import { useSheet } from "@/lib/hooks";
import { native } from "@/lib/native";
import { useNotify } from "@/lib/notify";
import { useSession } from "@/lib/session";
import { useStore } from "@/lib/store";
import { ConfirmDialog } from "./ConfirmDialog";
import { Group } from "./Group";
import { Section } from "./Page";
import { Row } from "./SettingsRow";

/** The account part of the settings for someone without one. */
export function GuestAccount() {
  const { db } = useStore();
  const { signedOut } = useSession();
  const notify = useNotify();
  const confirm = useSheet("delete-guest");
  const remove = async () => {
    try {
      await db.delete();
      forgetGuest();
      signedOut();
      await native?.clearCachedExports();
    } catch {
      confirm.hide();
      notify("Could not delete the data. Try again.");
    }
  };
  return (
    <Section title="Account">
      <Group>
        <Row label="Keep your workouts safe" hint="Uninstalling Fit or clearing its data deletes them.">
          <Button variant="contained" component={Link} to="/signup">
            Create an account
          </Button>
        </Row>
        <Row label="Already have an account?" hint="You can add these workouts to it.">
          <Button variant="contained" color="tonal" component={Link} to="/login">
            Sign in
          </Button>
        </Row>
        <Row label="Delete guest data" hint="Deletes everything you logged on this phone.">
          <Button color="error" variant="outlined" aria-label="Delete guest data" onClick={confirm.show}>
            Delete
          </Button>
        </Row>
      </Group>
      <ConfirmDialog
        open={confirm.open}
        title="Delete all guest data?"
        text="This deletes every workout, routine and setting on this phone. There is no copy anywhere else, and it cannot be undone."
        confirm="Delete everything"
        cancel="Keep my data"
        onConfirm={() => void remove()}
        onCancel={confirm.hide}
      />
    </Section>
  );
}
