import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";

interface Props {
  title: string;
  description?: string;
  onClose: () => void;
  onSubmit: () => void;
  submitting?: boolean;
  submitLabel?: string;
  onDelete?: () => void;
  deleteLabel?: string;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

/** Diálogo estándar de formulario: Enter envía, botones Guardar / Cancelar / Eliminar. */
export function FormDialog({ title, description, onClose, onSubmit, submitting, submitLabel = "Guardar", onDelete, deleteLabel = "Eliminar", size = "lg", children }: Props) {
  return (
    <Dialog
      open
      onClose={onClose}
      size={size}
      title={title}
      description={description}
      footer={
        <>
          {onDelete && (
            <Button variant="ghost" className="mr-auto text-danger hover:text-danger" icon={<Trash2 className="size-4" />} onClick={onDelete}>
              {deleteLabel}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={onSubmit} loading={submitting}>{submitLabel}</Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}
