import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router";
import type { z } from "zod";
import { PASSWORD_MIN } from "@shared/schemas";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters. A few random words work well.`;

type Texts = Record<string, string>;

/** What is wrong with each field, in the same words the server would use. */
function mistakesIn(schema: z.ZodType, values: Texts): Texts {
  const mistakes: Texts = {};
  for (const { path, message } of schema.safeParse(values).error?.issues ?? []) mistakes[path.join(".")] ??= message;
  return mistakes;
}

/**
 * The state of a form: what is typed, what is wrong with it, and whether it is being sent. Mistakes show at their
 * field, which also gets the focus. Anything else, including a complaint about something not on screen, is `message`.
 */
export function useForm<Values extends Texts>(schema: z.ZodType, initial: Values, send: (values: Values) => Promise<void>) {
  const [values, setValues] = useState(initial);
  const [mistakes, setMistakes] = useState<Texts>({});
  const [message, setMessage] = useState<string>();
  const [isBusy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (failures > 0) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [failures]);

  const show = (found: Texts, otherwise?: string) => {
    const notOnScreen = Object.keys(found).find((name) => !(name in initial));
    setMistakes(found);
    setMessage(notOnScreen ? found[notOnScreen] : otherwise);
    setFailures((n) => n + 1);
  };
  const onSubmit = async () => {
    const found = mistakesIn(schema, values);
    if (Object.keys(found).length > 0) return show(found);
    setBusy(true);
    setMistakes({});
    setMessage(undefined);
    try {
      await send(values);
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      show(fields, Object.keys(fields).length > 0 ? undefined : (error as Error).message);
    }
    setBusy(false);
  };

  return {
    values,
    message,
    isBusy,
    form: {
      ref,
      onSubmit: (event: FormEvent) => {
        event.preventDefault();
        if (!isBusy) void onSubmit();
      },
    },
    field: (name: keyof Values & string) => ({
      value: values[name]!,
      error: mistakes[name],
      onChange: (value: string) => {
        setValues((current) => ({ ...current, [name]: value }));
        setMistakes(({ [name]: _fixed, ...others }) => others);
      },
    }),
  };
}

export function Form({ message, form, children }: { message?: string; form: ReturnType<typeof useForm>["form"]; children: ReactNode }) {
  return (
    <Box component="form" noValidate {...form} sx={{ display: "grid", gap: 2 }}>
      {message && <Alert severity="error">{message}</Alert>}
      {children}
    </Box>
  );
}

export function EmailField({ value, onChange, error }: { value: string; onChange(value: string): void; error?: string }) {
  return (
    <TextField
      label="Email"
      type="email"
      autoComplete="username"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={!!error}
      helperText={error}
      slotProps={{ htmlInput: { inputMode: "email", autoCapitalize: "none", maxLength: 254 } }}
    />
  );
}

/** The address typed on the screen before this one, so nobody types it twice. Pass it on in the state of a link. */
export function useTypedEmail(): string {
  const { state } = useLocation() as { state: { email?: string } | null };
  const { unconfirmed } = useSession();
  return state?.email ?? unconfirmed?.email ?? "";
}
