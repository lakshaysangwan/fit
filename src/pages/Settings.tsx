import { Link } from "react-router";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useColorScheme } from "@mui/material/styles";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { SETTINGS_ID, type Settings as SettingsData } from "@shared/schemas";
import { BackupRows } from "@/components/Backup";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { GuestAccount } from "@/components/GuestAccount";
import { GuestLeftOut } from "@/components/GuestLeftOut";
import { canGetApp, GetAppRow, NEWEST_APK } from "@/components/GetApp";
import { Group } from "@/components/Group";
import { useInstallHelp } from "@/lib/install";
import { Page, Section } from "@/components/Page";
import { Row } from "@/components/SettingsRow";
import { PasswordField } from "@/components/PasswordField";
import { PlateSizes } from "@/components/PlateSizes";
import { PublicLinks } from "@/components/PublicLinks";
import { useSyncText } from "@/components/SyncStatus";
import { api, ApiError } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { isGuest } from "@/lib/guest";
import { useSheet } from "@/lib/hooks";
import { native } from "@/lib/native";
import { useNotify } from "@/lib/notify";
import { saveFile } from "@/lib/saveFile";
import { useSession } from "@/lib/session";
import { useStore } from "@/lib/store";
import { checkForUpdate, type CheckResult } from "@/lib/update";

const WEIGHT_CHOICES: Option<SettingsData["weightUnit"]>[] = [
  { value: "kg", label: "kg" },
  { value: "lb", label: "lb" },
];
const DISTANCE_CHOICES: Option<SettingsData["distanceUnit"]>[] = [
  { value: "km", label: "km" },
  { value: "mi", label: "miles" },
];
const REST_CHOICES: Option<number>[] = [
  { value: 0, label: "Off" },
  { value: 60, label: "1:00" },
  { value: 90, label: "1:30" },
  { value: 120, label: "2:00" },
  { value: 180, label: "3:00" },
];
type ThemeMode = "system" | "light" | "dark";
const THEME_CHOICES: Option<ThemeMode>[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function Settings() {
  const { user, settings, change } = useStore();
  const { mode, setMode } = useColorScheme();
  const set = (part: Partial<SettingsData>) => void change("settings", SETTINGS_ID, () => ({ ...settings, ...part }));
  return (
    <Page title="Settings">
      <Section title="Training">
        <Group>
          <Choice label="Weight" value={settings.weightUnit} options={WEIGHT_CHOICES} onChange={(weightUnit) => set({ weightUnit })} />
          <PlateSizes />
          <Choice label="Distance" value={settings.distanceUnit} options={DISTANCE_CHOICES} onChange={(distanceUnit) => set({ distanceUnit })} />
          <Choice label="Rest timer" hint="Counts down after each set and tells you when to go again." value={settings.restS} options={REST_CHOICES} onChange={(restS) => set({ restS })} />
        </Group>
      </Section>
      <Section title="Appearance">
        <Group>
          <Choice<ThemeMode> label="Theme" hint="Auto follows your device." value={mode ?? "system"} options={THEME_CHOICES} onChange={setMode} />
        </Group>
      </Section>
      <DataSection />
      <InstallSection />
      {isGuest(user) ? <GuestAccount /> : <AccountSection />}
      <AppVersion />
      <Group>
        <Row label="Open source">
          <Button component={Link} to="/settings/licences">Licences</Button>
        </Row>
      </Group>
      <PublicLinks showSource />
    </Page>
  );
}

interface Option<T> {
  value: T;
  label: string;
}
interface ChoiceProps<T extends string | number> {
  label: string;
  hint?: string;
  value: T;
  options: Option<T>[];
  onChange(value: T): void;
}

function Choice<T extends string | number>({ label, hint, value, options, onChange }: ChoiceProps<T>) {
  const labelId = useId();
  return (
    <Row label={label} labelId={labelId} hint={hint}>
      {/* Beside the label it is as wide as it needs to be. On a line of its own it takes the whole line. */}
      <ToggleButtonGroup exclusive sx={{ flex: "1 1 max-content", minWidth: 160 }} aria-labelledby={labelId} value={value} onChange={(_, next: T | null) => next !== null && onChange(next)}>
        {options.map((option) => (
          <ToggleButton key={option.value} value={option.value}>
            {option.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Row>
  );
}

const workouts = (n: number) => `${n} ${n === 1 ? "workout" : "workouts"}`;

function DataSection() {
  const { user, finished, exerciseOf, settings, sync } = useStore();
  const notify = useNotify();
  const download = () => {
    // The BOM tells Excel the file is UTF-8, so names with accents or emoji survive.
    const text = `\uFEFF${toCsv(finished, exerciseOf, settings)}`;
    const name = `fit-workouts-${new Date().toLocaleDateString("sv")}.csv`;
    void saveFile(name, text, "text/csv").catch(() => notify("Could not share the file. Try again."));
  };
  return (
    <Section title="Your data">
      <Group>
        <Row label="Sync" hint={useSyncText()}>
          {sync.status !== "local" && (
            <Button variant="contained" color="tonal" onClick={sync.now}>
              Sync now
            </Button>
          )}
        </Row>
        <Row label="Download as a spreadsheet" hint={`${workouts(finished.length)}, as a CSV file.`}>
          <Button variant="contained" color="tonal" disabled={finished.length === 0} onClick={download}>
            Download
          </Button>
        </Row>
        <BackupRows />
        {!isGuest(user) && <GuestLeftOut />}
      </Group>
    </Section>
  );
}

const UPDATE_HINTS: Record<CheckResult, string> = {
  newer: "A new version is available.",
  newest: "You have the newest version.",
  failed: "Could not check. Try again when you are online.",
};

/** Only in the Android app. The website is always the newest one. */
function AppVersion() {
  const [version, setVersion] = useState<string>();
  const [result, setResult] = useState<CheckResult>();
  const [isBusy, setBusy] = useState(false);
  useEffect(() => void native?.version().then(setVersion, () => undefined), []);
  if (!version || !checkForUpdate) return null;
  const check = async () => {
    setBusy(true);
    setResult(await checkForUpdate!());
    setBusy(false);
  };
  return (
    <Section title="About">
      <Group>
        <Row label={`Fit ${version}`} hint={result && UPDATE_HINTS[result]}>
          {result === "newer" ? (
            <Button variant="contained" href={NEWEST_APK} target="_blank" rel="noopener">
              Download
            </Button>
          ) : (
            <Button variant="contained" color="tonal" loading={isBusy} onClick={() => void check()}>
              Check for updates
            </Button>
          )}
        </Row>
      </Group>
    </Section>
  );
}

function InstallSection() {
  const help = useInstallHelp();
  const offersApp = canGetApp();
  if (!help && !offersApp) return null;
  return (
    <Section title="On this device">
      <Group>
        {offersApp && <GetAppRow />}
        {!offersApp && help && (
          <Row label="Add to home screen" hint={help.text}>
            {help.install && (
              <Button variant="contained" color="tonal" onClick={() => void help.install?.()}>
                Install
              </Button>
            )}
          </Row>
        )}
      </Group>
    </Section>
  );
}

function AccountSection() {
  const { user, db, sync } = useStore();
  const { signedOut } = useSession();
  const notify = useNotify();
  const remove = useSheet("delete-account");
  const confirm = useSheet("sign-out");

  const signOut = async () => {
    try {
      await api("POST", `/auth/logout?userId=${encodeURIComponent(user.id)}`);
      await Promise.all([signedOut(), db.delete()]);
    } catch (err) {
      confirm.hide();
      notify(err instanceof Error ? err.message : "Could not sign out");
    }
  };
  return (
    <Section title="Account">
      <Group>
        <Row label={user.email} hint="Signed in">
          <Button variant="contained" color="tonal" onClick={() => (sync.unsynced ? confirm.show() : void signOut())}>
            Sign out
          </Button>
        </Row>
        <Row label="Delete account" hint="Deletes your account and the data on this device. Offline copies may remain on other devices.">
          <Button color="error" variant="outlined" aria-label="Delete account" onClick={remove.show}>
            Delete
          </Button>
        </Row>
      </Group>
      <ConfirmDialog
        open={confirm.open}
        title="Sign out now?"
        text={`${sync.unsynced} ${sync.unsynced === 1 ? "change has" : "changes have"} not reached your account yet. Signing out deletes ${sync.unsynced === 1 ? "it" : "them"} from this device.`}
        confirm="Sign out anyway"
        cancel="Stay signed in"
        onConfirm={() => void signOut()}
        onCancel={confirm.hide}
      />
      <Dialog open={remove.open} onClose={remove.hide} fullWidth maxWidth="xs">
        <DeleteAccountForm onClose={remove.hide} />
      </Dialog>
    </Section>
  );
}

function DeleteAccountForm({ onClose }: { onClose(): void }) {
  const { db } = useStore();
  const { signedOut } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current!.querySelector("input")!.focus(), []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await api("POST", `/auth/delete-account?userId=${encodeURIComponent(db.userId)}`, { password });
      await Promise.all([signedOut("deleted"), db.delete()]);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.password ?? err.message) : (err as Error).message);
    }
  };
  return (
    <form ref={form} onSubmit={(e) => void submit(e)}>
      <DialogTitle>Delete your account?</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2 }}>
        <DialogContentText>This deletes every workout, routine and setting, on all your devices. It cannot be undone. Download your data first if you want to keep it.</DialogContentText>
        <PasswordField label="Your password" autoComplete="current-password" value={password} onChange={setPassword} error={error} />
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>Keep my account</Button>
        <Button type="submit" color="error" disabled={!password}>
          Delete everything
        </Button>
      </DialogActions>
    </form>
  );
}
