import { useState } from "react";

const TABS = [
  ["transcript", "이수 과목"],
  ["graduation", "졸업 요건"],
  ["graph", "선수 관계"],
  ["planner", "수강 설계"],
  ["recommend", "AI 추천"],
];

const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

export function useTabs() {
  const [current, setCurrent] = useState(() => {
    const requested = location.hash.slice(1);

    return TABS.some(([name]) => name === requested) ? requested : "transcript";
  });

  const open = (name, { focus = false } = {}) => {
    setCurrent(name);
    history.replaceState(null, "", `#${name}`);

    if (focus) {
      document.getElementById(`tab-${name}`).focus();
    }
  };

  return { current, open };
}

export function Tabs({ tabs }) {
  const moveFocus = (event, index) => {
    const step = STEPS[event.key];

    if (step) {
      const [name] = TABS[(index + step + TABS.length) % TABS.length];
      tabs.open(name, { focus: true });
    }
  };

  return (
    <nav className="tabs" role="tablist" aria-label="기능">
      {TABS.map(([name, label], index) => (
        <button
          key={name}
          type="button"
          role="tab"
          id={`tab-${name}`}
          aria-controls={`panel-${name}`}
          aria-selected={tabs.current === name}
          tabIndex={tabs.current === name ? 0 : -1}
          onClick={() => tabs.open(name)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

/** 탭을 옮겨도 입력하던 내용이 남도록 화면을 없애지 않고 숨긴다. */
export function TabPanel({ name, isOpen, children }) {
  return (
    <section id={`panel-${name}`} role="tabpanel" aria-labelledby={`tab-${name}`} hidden={!isOpen}>
      {children}
    </section>
  );
}
