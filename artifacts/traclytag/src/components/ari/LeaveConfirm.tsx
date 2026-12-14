import { useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";

/**
 * Final QC (14/12/2026): styled "leave without saving?" confirm that replaces the browser's native window.confirm
 * on form pages. Same decision as before: Stay keeps the user on the page, Leave runs the same navigation.
 *
 * Usage: const leave = useLeaveConfirm(); ... leave.ask(() => setLocation("/x")); ... {leave.dialog}
 */
export function useLeaveConfirm(text = "Your changes are not saved yet. If you leave now, they will be lost.") {
  const [next, setNext] = useState<null | (() => void)>(null);
  const ask = (onLeave: () => void) => setNext(() => onLeave);
  const dialog: ReactNode = (
    <AlertDialog open={next !== null} onOpenChange={(o) => { if (!o) setNext(null); }}>
      <AlertDialogContent className="ari-pg ari-dlg dgd sm:max-w-[480px] w-[calc(100vw-56px)] p-0 gap-0 overflow-hidden rounded-[18px] border-0">
        <AlertDialogHeader className="dlg-h text-left space-y-0">
          <div>
            <AlertDialogTitle asChild><h3><AlertTriangle />Leave without saving?</h3></AlertDialogTitle>
            <AlertDialogDescription asChild><p>{text}</p></AlertDialogDescription>
          </div>
        </AlertDialogHeader>
        <AlertDialogFooter className="dlg-f">
          <button type="button" className="btn2" onClick={() => setNext(null)}>Stay on page</button>
          <button type="button" className="btn danger" onClick={() => { const go = next; setNext(null); go?.(); }}>Leave</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { ask, dialog };
}
