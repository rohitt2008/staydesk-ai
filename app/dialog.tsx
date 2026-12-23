import { useRef, useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export default function Dialog({
  children,
  onClose,
  className = "",
}: {
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = scroll;
    };
  }, []);
  return (
    <dialog
      className={"panel overlay " + className}
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="modal">
        <button
          autoFocus
          type="button"
          aria-label="Close"
          className="icon"
          onClick={onClose}
        >
          <X />
        </button>
        {children}
      </section>
    </dialog>
  );
}
