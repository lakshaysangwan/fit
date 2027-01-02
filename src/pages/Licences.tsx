import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { Page } from "@/components/Page";
import { native } from "@/lib/native";

interface Notice {
  name: string;
  version?: string;
  licence: string;
  text: string;
}

async function readNotices(path: string): Promise<Notice[]> {
  const { default: notices } = await import(/* @vite-ignore */ path) as { default: Notice[] };
  return notices;
}

export function Licences() {
  const [notices, setNotices] = useState<Notice[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    void Promise.all([
      readNotices("/fit-licences.js"),
      native ? readNotices("/fit-native-licences.js").catch(() => {
        setError(true);
        return [];
      }) : [],
    ]).then(([web, android]) => setNotices([...web, ...android]), () => setError(true));
  }, []);
  return (
    <Page title="Licences" back="/settings">
      {error && <Alert severity="error">Some licence notices could not be opened.</Alert>}
      {notices?.map(({ name, version, licence, text }) => (
        <Box component="details" key={`${name}@${version ?? ""}`} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2 }}>
          <Typography component="summary" sx={{ cursor: "pointer", overflowWrap: "anywhere" }}>
            {name}{version && ` ${version}`} · {licence}
          </Typography>
          <Box component="pre" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: "0.875rem" }}>{text}</Box>
        </Box>
      ))}
    </Page>
  );
}
