import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { inWords } from "@/lib/additions";
import { BackupError, makeBackup, missingFrom, openBackup, restore, type Backup } from "@/lib/backup";
import type { LocalRecord } from "@/lib/db";
import { formatFullDate } from "@/lib/dates";
import { useSheet } from "@/lib/hooks";
import { native } from "@/lib/native";
import { useNotify } from "@/lib/notify";
import { saveFile } from "@/lib/saveFile";
import { useStore } from "@/lib/store";
import { Row } from "./SettingsRow";

/** Files from Google Drive and others often come without their type, and Android's picker would then refuse them. */
const ACCEPT = native ? undefined : ".json,application/json";

/** Keeping everything in a file, and putting back what is missing. */
export function BackupRows() {
  return (
    <>
      <BackUp />
      <Restore />
    </>
  );
}

function BackUp() {
  const { db } = useStore();
  const notify = useNotify();
  const [isBusy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { name, text, leftOut } = await makeBackup(db);
      await saveFile(name, text, "application/json");
      if (leftOut) notify(`${leftOut} unfinished ${leftOut === 1 ? "item was" : "items were"} left out, such as a routine without a name.`);
    } catch {
      notify("Could not make the backup. Try again.");
    }
    setBusy(false);
  };
  return (
    <Row label="Back up" hint="Everything in one file. It is not encrypted, so anyone who has it can read your workouts.">
      <Button variant="contained" color="tonal" loading={isBusy} onClick={() => void save()}>
        Back up
      </Button>
    </Row>
  );
}

/** What the chosen file turned out to be. */
type Found = { problem: string } | { backup: Backup; missing: LocalRecord[] };

function Restore() {
  const { db, sync } = useStore();
  const notify = useNotify();
  const input = useRef<HTMLInputElement>(null);
  const sheet = useSheet("restore");
  const [found, setFound] = useState<Found>();
  const [isBusy, setBusy] = useState(false);
  // After a reload the address still has the dialog, but not for which file.
  const isLost = sheet.open && !found;
  const { hide } = sheet;
  useEffect(() => {
    if (isLost) hide();
  }, [isLost, hide]);

  const choose = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const file = target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const backup = await openBackup(file);
      setFound({ backup, missing: await missingFrom(db, backup) });
    } catch (error) {
      setFound({ problem: error instanceof BackupError ? error.message : "This file could not be opened. Try again." });
    }
    // Choosing the same file again has to count as a change.
    target.value = "";
    setBusy(false);
    sheet.show();
  };
  const add = async (backup: Backup) => {
    setBusy(true);
    try {
      const added = await restore(db, backup);
      notify(added.length ? `Added ${inWords(added)}.` : "Everything was already here.");
      sync.now();
    } catch {
      notify("Could not add the backup. Nothing was changed.");
    }
    setBusy(false);
    hide();
  };
  const missing = found && "missing" in found && found.missing.length > 0 ? found : null;
  return (
    <Row label="Restore a backup" hint="Adds what is missing. Nothing you have is changed or deleted.">
      <input ref={input} type="file" accept={ACCEPT} hidden aria-label="Backup file" onChange={(event) => void choose(event)} />
      <Button variant="contained" color="tonal" loading={isBusy && !sheet.open} onClick={() => input.current!.click()}>
        Choose file
      </Button>
      <Dialog open={sheet.open && !!found} onClose={hide} fullWidth maxWidth="xs">
        {found && <FoundText found={found} />}
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={hide}>{missing ? "Cancel" : "Close"}</Button>
          {missing && (
            <Button variant="contained" loading={isBusy} onClick={() => void add(missing.backup)}>
              Add them
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Row>
  );
}

function FoundText({ found }: { found: Found }) {
  if ("problem" in found) {
    return (
      <>
        <DialogTitle>Nothing was restored</DialogTitle>
        <DialogContent>
          <DialogContentText>{found.problem}</DialogContentText>
        </DialogContent>
      </>
    );
  }
  const { backup, missing } = found;
  return (
    <>
      <DialogTitle>Backup from {formatFullDate(backup.madeAt)}</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 1.5 }}>
        <DialogContentText>It holds {inWords(backup.records) || "nothing"}.</DialogContentText>
        <DialogContentText sx={{ color: "text.primary", fontWeight: 600 }}>
          {missing.length ? `Will be added: ${inWords(missing)}.` : "Everything in it is already here."}
        </DialogContentText>
        {missing.length > 0 && <DialogContentText>What you have now stays as it is, also where the backup differs.</DialogContentText>}
      </DialogContent>
    </>
  );
}
