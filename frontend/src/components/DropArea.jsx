import { useState } from "react";

/** 과목 카드를 놓을 수 있는 칸. onDrop에 과목 코드를 넘긴다. */
export function DropArea({ className, onDrop, children, ...props }) {
  const [isOver, setIsOver] = useState(false);

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsOver(true);
  };

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsOver(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsOver(false);
    onDrop(event.dataTransfer.getData("text/plain"));
  };

  return (
    <div
      {...props}
      className={`${className} ${isOver ? "is-over" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
    </div>
  );
}
