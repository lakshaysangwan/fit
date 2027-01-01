import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

const NUMBER = /(\d[\d.,:]*)/;

interface Props {
  /** A formatted value such as "72.5 kg", "1 h 5 min" or "5:36 /km". Its digits are shown large, the rest small. */
  value: string;
  label?: string;
  size?: "numeralXL" | "numeralL" | "numeralM" | "numeralS";
  /** Colour of the label and the units. Change it on coloured cards. */
  quiet?: string;
}

/** A number worth looking at, with its unit kept quiet beside it and what it means above. */
export function Figure({ value, label, size = "numeralM", quiet = "text.secondary" }: Props) {
  return (
    <Box sx={{ minWidth: 0 }}>
      {label && (
        <Typography variant="body2" sx={{ color: quiet }}>
          {label}
        </Typography>
      )}
      <Typography variant={size} component="p">
        {value.split(NUMBER).map((part, i) =>
          NUMBER.test(part) ? (
            part
          ) : (
            <Box key={i} component="span" sx={{ fontSize: "1rem", fontWeight: 500, letterSpacing: 0, color: quiet }}>
              {part}
            </Box>
          ),
        )}
      </Typography>
    </Box>
  );
}
