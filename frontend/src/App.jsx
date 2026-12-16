import { useCallback, useEffect, useState } from "react";

import { Account } from "./components/Account.jsx";
import { GraduationPanel } from "./components/GraduationPanel.jsx";
import { GraphPanel } from "./components/GraphPanel.jsx";
import { Overview } from "./components/Overview.jsx";
import { PlannerPanel } from "./components/PlannerPanel.jsx";
import { RecommendPanel } from "./components/RecommendPanel.jsx";
import { Tabs, useTabs } from "./components/Tabs.jsx";
import { TranscriptPanel } from "./components/TranscriptPanel.jsx";
import { useAccount } from "./hooks/useAccount.js";
import { useCatalog } from "./hooks/useCatalog.js";
import { useGraduation } from "./hooks/useGraduation.js";
import { readRecord, writeRecord } from "./lib/storage.js";

export function App() {
  const [record, setRecord] = useState(readRecord);
  const { catalog, error: catalogError } = useCatalog();
  const { graduation, simulation, error } = useGraduation(catalog, record);
  const account = useAccount(record, setRecord);
  const tabs = useTabs();

  useEffect(() => writeRecord(record), [record]);

  const updateRecord = useCallback((changes) => {
    setRecord((current) => ({ ...current, ...changes }));
  }, []);

  const message = catalogError || error;
  const showsOverview = record.completed.length > 0 && !["graduation", "planner"].includes(tabs.current);
  const panelProps = { catalog, record, setRecord, updateRecord };

  return (
    <>
      <header className="site-header">
        <div>
          <h1>커리큘럼 관리</h1>
          <p>서울대학교 컴퓨터공학부 21학번 기준</p>
        </div>

        {account.isAvailable && <Account account={account} />}
      </header>

      {showsOverview && graduation && <Overview result={graduation} />}

      <Tabs tabs={tabs} />

      {message && <p id="error" className="error" role="alert">{message}</p>}

      <main>
        {!catalog && !message && <p className="empty" role="status">불러오는 중입니다.</p>}

        {catalog && (
          <>
            <TranscriptPanel isOpen={tabs.current === "transcript"} isLoggedIn={account.user !== null} {...panelProps} />
            <GraduationPanel
              isOpen={tabs.current === "graduation"}
              result={graduation}
              onRegister={() => tabs.open("transcript", { focus: true })}
              {...panelProps}
            />
            <GraphPanel isOpen={tabs.current === "graph"} {...panelProps} />
            <PlannerPanel
              isOpen={tabs.current === "planner"}
              graduation={graduation}
              simulation={simulation}
              {...panelProps}
            />
            <RecommendPanel isOpen={tabs.current === "recommend"} {...panelProps} />
          </>
        )}
      </main>
    </>
  );
}
