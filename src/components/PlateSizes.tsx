import Button from "@mui/material/Button";
import { useSheet } from "@/lib/hooks";
import { plateSizes } from "@/lib/plates";
import { useStore } from "@/lib/store";
import { OwnPlates } from "./OwnPlates";
import { Row } from "./SettingsRow";

/** The plates of this person's gym, and the way to change them. */
export function PlateSizes() {
  const { settings } = useStore();
  const unit = settings.weightUnit;
  const sheet = useSheet("plate-sizes");
  const sizes = plateSizes(settings, unit).map((size) => size.toLocaleString());
  return (
    <Row label="Plate sizes" hint={`${sizes.join(", ")} ${unit}`}>
      <Button variant="contained" color="tonal" aria-haspopup="dialog" aria-label="Change plate sizes" onClick={sheet.show}>
        Change
      </Button>
      <OwnPlates open={sheet.open} onClose={sheet.hide} unit={unit} />
    </Row>
  );
}
