import ClearIcon from "@mui/icons-material/CloseRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import type { SxProps, Theme } from "@mui/material/styles";
import TextField from "@mui/material/TextField";
import { useRef } from "react";

interface Props {
  label: string;
  placeholder: string;
  value: string;
  onChange(value: string): void;
  autoFocus?: boolean;
  /** Puts the keyboard away on Enter. On a phone that leaves more room for the results. */
  blurOnEnter?: boolean;
  sx?: SxProps<Theme>;
}

/** Narrows a list while typing. */
export function SearchField({ label, placeholder, value, onChange, autoFocus, blurOnEnter = true, sx }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <TextField
      autoFocus={autoFocus}
      inputRef={input}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      // Typing again after an earlier search starts a new one.
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === "Enter" && blurOnEnter && input.current?.blur()}
      sx={sx}
      slotProps={{
        htmlInput: { role: "searchbox", "aria-label": label, enterKeyHint: "search", autoCapitalize: "none", autoCorrect: "off", spellCheck: false },
        input: {
          sx: { borderRadius: 999, bgcolor: "background.paper", pr: 0.5 },
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
          endAdornment: value && (
            <IconButton aria-label="Clear search" onClick={clear}>
              <ClearIcon />
            </IconButton>
          ),
        },
      }}
    />
  );
}
