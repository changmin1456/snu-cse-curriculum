import { CreditProgress } from "./CreditProgress.jsx";
import { Badge, findRequirement, GpaRow, RequirementDetails, Warnings } from "./RequirementDetails.jsx";
import { Select } from "./Select.jsx";
import { TabPanel } from "./Tabs.jsx";

const SUMMARY_ITEMS = [
  ["total", "총 이수학점"],
  ["major", "전공학점"],
  ["general", "교양학점"],
];

export function GraduationPanel({ isOpen, catalog, record, updateRecord, result, onRegister }) {
  const { requirements } = catalog;
  const isRegistered = record.completed.length > 0;

  return (
    <TabPanel name="graduation" isOpen={isOpen}>
      <div className="section-title with-actions">
        <div>
          <h2>졸업 요건</h2>
          <p>지금까지 이수한 과목으로 계산합니다.</p>
        </div>

        <Select
          id="track"
          aria-label="전공 형태"
          options={requirements.tracks.map((track) => [track.id, `${track.name} (${track.major_credits}학점)`])}
          value={record.track}
          onChange={(event) => updateRecord({ track: event.target.value })}
        />
      </div>

      {result && (
        <div id="graduation-result">
          {isRegistered && result.can_graduate && (
            <p className="verdict is-met">졸업 요건을 모두 충족했습니다.</p>
          )}

          <div className="summary-cards">
            {SUMMARY_ITEMS.map(([id, label]) => (
              <SummaryCard key={id} item={findRequirement(result, id)} label={label} isRegistered={isRegistered} />
            ))}
          </div>

          {isRegistered ? (
            <GpaRow result={result} />
          ) : (
            <div className="guide">
              <p>이수 과목을 등록하면 학점과 평점을 확인할 수 있어요.</p>
              <button type="button" className="primary" onClick={onRegister}>이수 과목 등록</button>
            </div>
          )}

          <Warnings warnings={result.warnings} />
          <RequirementDetails
            result={result}
            showsStatus={isRegistered}
            openGroup="전공"
            record={record}
            onCheck={updateRecord}
          />
        </div>
      )}

      <aside className="notices card">
        <h3>확인하세요</h3>
        <ul id="notices">
          {requirements.notices.map((notice) => <li key={notice}>{notice}</li>)}
        </ul>
        <p id="sources">
          출처 ({requirements.checked_at} 확인):{" "}
          {requirements.sources.map((source) => (
            <span key={source.url}>
              <a href={source.url} target="_blank" rel="noopener">{source.name}</a>{"  "}
            </span>
          ))}
        </p>
      </aside>
    </TabPanel>
  );
}

function SummaryCard({ item, label, isRegistered }) {
  const remaining = Math.round((item.required - item.current) * 10) / 10;

  return (
    <div className="summary-card card">
      <h3>{label}</h3>
      <p className="amount"><strong>{item.current}</strong> / {item.required}학점 이수</p>
      <CreditProgress item={item} label={label} />
      {isRegistered && (
        <p className="remaining">{item.is_met ? <Badge status="met" /> : `${remaining}학점 남음`}</p>
      )}
    </div>
  );
}
