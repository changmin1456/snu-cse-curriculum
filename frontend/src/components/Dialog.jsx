import { useEffect, useRef } from "react";

/** 열리면 초점을 가두고 Esc로 닫히는 브라우저 기본 대화상자를 쓴다. */
export function Dialog({ title, onClose, children }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();

    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h3>{title}</h3>
      {children}
    </dialog>
  );
}
