import { useState } from "react";
import type { z } from "zod";
import { toast } from "sonner";
import { ApiError, errorMessage } from "./api";

type Values = Record<string, unknown>;

/**
 * Formulario simple: valores como strings, validación Zod compartida con el servidor
 * y errores del servidor mapeados a cada campo.
 */
export function useForm<V extends Values>(initial: V) {
  const [values, setValues] = useState<V>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof V>(key: K, value: V[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key as string]) setErrors(({ [key as string]: _omit, ...rest }) => rest);
  };

  /** Props listas para <Field>, <SelectField>, <TextareaField>. */
  const field = (key: keyof V & string) => ({
    name: key,
    value: (values[key] ?? "") as string,
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as V[typeof key]),
    error: errors[key],
  });

  /** Valida (opcionalmente transformando los valores antes) y ejecuta la acción con los datos ya validados. */
  async function submit<S extends z.ZodType>(
    schema: S,
    action: (data: z.output<S>) => Promise<unknown>,
    prepare?: (v: V) => unknown,
  ) {
    const parsed = schema.safeParse(prepare ? prepare(values) : values);
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0] ?? "_")] ??= i.message));
      setErrors(f);
      return false;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await action(parsed.data);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast.error(errorMessage(e));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { values, setValues, set, field, errors, setErrors, submitting, submit };
}
