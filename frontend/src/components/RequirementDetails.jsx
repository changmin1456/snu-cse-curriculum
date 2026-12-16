import { useState } from "react";

const GPA_ITEMS = [
  ["total_gpa", "전체 평점"],
  ["major_gpa", "전공 평점"],
];

// 위쪽 카드나 막대에 이미 나오는 요건
const SUMMARY_IDS = ["total", "major", "general", "total_gpa", "major_gpa"];

const GROUPS = ["전공", "교양", "기타 졸업 요건"];

const STATUS_LABELS = { met: "충족", unmet: "미충족", check: "확인 필요" };

// 사용자가 직접 확인해서 체크하는 요건
const MANUAL_CHECKS = {
  life_respect: ["lifeRespectDone", "이수했어요"],
  thesis: ["thesisDone", "통과했어요"],
};

const MAX_VISIBLE_OPTIONS = 3;

export function findRequirement(result, id) {
  return result.requirements.find((item) => item.id === id);
}

export function Badge({ status }) {
  return <span className={`badge ${status}`}>{STATUS_LABELS[status]}</span>;
}

export function Warnings({ warnings }) {
  if (warnings.length === 0) {
    return null;
  }

  return (
    <ul className="warnings">
      {[...new Set(warnings)].map((warning) => <li key={warning}>{warning}</li>)}
    </ul>
  );
}

export function GpaRow({ result }) {
  return (
    <dl className="gpa-row">
      {GPA_ITEMS.map(([id, label]) => {
        const item = findRequirement(result, id);

        return (
          <div key={id}>
            <dt>{label}</dt>
            <dd>
              {item.current === null ? (
                "성적 미입력"
              ) : (
                <><strong>{item.current.toFixed(2)}</strong> (기준 {item.required.toFixed(1)} 이상)</>
              )}
            </dd>
            <Badge status={item.status} />
          </div>
        );
      })}
    </dl>
  );
}

/** onCheck가 없으면 직접 확인하는 요건의 체크 상자를 보여 주지 않는다. */
export function RequirementDetails({ result, showsStatus, openGroup = null, record, onCheck = null }) {
  const [unmetOnly, setUnmetOnly] = useState(false);

  const items = result.requirements.filter((item) => !SUMMARY_IDS.includes(item.id));
  const hasVisibleItem = items.some((item) => !unmetOnly || !item.is_met);

  return (
    <section className="details card">
      <div className="details-head">
        <h3>세부 요건</h3>
        <div className="filter" role="group" aria-label="요건 거르기">
          <button type="button" aria-pressed={!unmetOnly} onClick={() => setUnmetOnly(false)}>전체</button>
          <button type="button" aria-pressed={unmetOnly} onClick={() => setUnmetOnly(true)}>미충족만</button>
        </div>
      </div>

      {GROUPS.map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        const metCount = groupItems.filter((item) => item.is_met).length;

        // 펼친 상태가 남도록 걸러진 항목도 없애지 않고 숨긴다.
        return (
          <Disclosure
            key={group}
            className="group"
            startsOpen={group === openGroup}
            hidden={unmetOnly && metCount === groupItems.length}
            summary={
              <>
                <span>{group}</span>
                {showsStatus && <small>{groupItems.length}개 중 {metCount}개 충족</small>}
              </>
            }
          >
            {groupItems.map((item) => (
              <Requirement
                key={item.id}
                item={item}
                hidden={unmetOnly && item.is_met}
                showsStatus={showsStatus}
                record={record}
                onCheck={onCheck}
              />
            ))}
          </Disclosure>
        );
      })}

      {!hasVisibleItem && <p className="empty">미충족 요건이 없습니다.</p>}
    </section>
  );
}

function Requirement({ item, hidden, showsStatus, record, onCheck }) {
  const manualCheck = onCheck && MANUAL_CHECKS[item.id];

  return (
    <div className="requirement" hidden={hidden}>
      <div className="requirement-head">
        <span className="requirement-name">{item.name}</span>
        {item.required !== null && (
          <span className="requirement-amount">{item.current} / {item.required}{item.unit} 이수</span>
        )}
        {(showsStatus || item.is_met) && <Badge status={item.status} />}
      </div>

      {item.note && <p>{item.note}</p>}
      {manualCheck && <ManualCheck item={item} check={manualCheck} record={record} onCheck={onCheck} />}

      {item.missing.length > 0 && (
        <Disclosure className="course-disclosure" summary={`남은 과목 ${item.missing.length}개`}>
          <CourseNames names={item.missing} />
        </Disclosure>
      )}

      {item.options.length > 0 && !item.is_met && <Options item={item} />}
    </div>
  );
}

function ManualCheck({ item, check, record, onCheck }) {
  const [key, label] = check;

  return (
    <label className="manual-check">
      <input
        type="checkbox"
        data-focus={`check-${item.id}`}
        aria-label={`${item.name} ${label}`}
        checked={record[key]}
        onChange={(event) => onCheck({ [key]: event.target.checked })}
      />{" "}
      {label}
    </label>
  );
}

/** 여러 과목 중 골라 듣는 요건은 몇 개를 들어야 하는지 먼저 알려 준다. */
function Options({ item }) {
  return (
    <div>
      <p className="option-rule">아래 {item.options.length}과목 중 {item.required}{item.unit} 이수</p>
      {item.options.length <= MAX_VISIBLE_OPTIONS ? (
        <CourseNames names={item.options} />
      ) : (
        <Disclosure className="course-disclosure" summary="선택할 수 있는 과목 보기">
          <CourseNames names={item.options} />
        </Disclosure>
      )}
    </div>
  );
}

export function CourseNames({ names }) {
  return (
    <ul className="course-names">
      {names.map((name) => <li key={name}>{name}</li>)}
    </ul>
  );
}

function Disclosure({ summary, startsOpen = false, children, ...props }) {
  const [isOpen, setIsOpen] = useState(startsOpen);

  return (
    <details {...props} open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
