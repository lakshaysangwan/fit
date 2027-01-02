import DoneIcon from "@mui/icons-material/CloudDoneOutlined";
import OffIcon from "@mui/icons-material/CloudOffOutlined";
import SyncIcon from "@mui/icons-material/CloudSyncOutlined";
import PhoneIcon from "@mui/icons-material/PhoneAndroidOutlined";
import IconButton from "@mui/material/IconButton";
import { useNotify } from "@/lib/notify";
import { useStore } from "@/lib/store";

const changes = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;

export function useSyncText(): string {
  const { status, unsynced } = useStore().sync;
  if (status === "local") return "Saved on this phone only";
  if (status === "syncing") return "Saving to your account…";
  if (status === "storage_limit") return "Your account is full. Your changes are safe on this device.";
  if (status === "offline") return unsynced ? `Offline. ${changes(unsynced)} saved on this device, waiting to upload.` : "Offline. Everything is saved.";
  if (unsynced) return status === "failed" ? `${changes(unsynced)} could not be uploaded yet. Still saved on this device.` : `${changes(unsynced)} waiting to upload.`;
  return status === "failed" ? "Could not check for changes. Trying again soon." : "Everything is saved to your account.";
}

/** A quiet cloud that answers "is my workout saved?". Tapping it says so in words and syncs now. */
export function SyncStatus() {
  const { sync } = useStore();
  const text = useSyncText();
  const notify = useNotify();
  const Icon = sync.status === "local" ? PhoneIcon : sync.status === "syncing" ? SyncIcon : sync.status === "synced" && !sync.unsynced ? DoneIcon : sync.status === "synced" ? SyncIcon : OffIcon;
  const tap = () => {
    notify(text);
    sync.now();
  };
  return (
    <IconButton onClick={tap} aria-label={text} sx={{ color: "text.secondary" }}>
      <Icon />
    </IconButton>
  );
}
