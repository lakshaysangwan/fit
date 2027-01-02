import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { DELETE_PATH, PRIVACY_PATH } from "@shared/pages";

/** Pages of the website, not of the app, so these are plain links. In the Android app, FitPlugin.java opens them in the browser. */
export function PublicLinks() {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", "& .MuiButton-root": { color: "text.secondary", px: 1.5 } }}>
      <Button href={PRIVACY_PATH}>Privacy policy</Button>
      <Button href={DELETE_PATH}>Delete your account</Button>
    </Box>
  );
}
