import { getBarWidths, getCreditItems, roundCredits } from "../lib/credits.js";
import { isPassed } from "../lib/record.js";
import { CourseNames, findRequirement } from "./RequirementDetails.jsx";

// 과목 이름이 정해지지 않은 교양 요건은 이 구분으로 카드를 만든다.
const CUSTOM_CATEGORIES = {
  language: "language",
  science: "science",
  worlds: "world:언어와 문학",
};

/** 표준 학기가 다른 것은 참고 사항이라 경고로 세지 않는다. */
export function countWarnings(issues) {
  return issues.filter((issue) => issue.kind !== "standard_semester").length;
}

/** 현재 요건과 계획 기준 요건의 차이를 예정 학점으로 보여 준다. */
export function Mission({ catalog, record, current, planned, onPick, onCreate }) {
  const isComplete = planned.is_plan_complete;
  const unmet = planned.requirements.filter((item) => item.status === "unmet");
  const unknown = planned.requirements.filter((item) => item.status === "check");

  const currentCredits = getCreditItems(current);
  const plannedCredits = getCreditItems(planned);
  const completedNames = [...new Set(record.completed.filter(isPassed).map((course) => course.name))];

  return (
    <section id="mission" className={`mission card ${isComplete ? "is-complete" : ""}`} aria-labelledby="mission-title">
      <div className="mission-head">
        <div>
          <p className="mission-project">졸업까지 한 턴</p>
          <h3 id="mission-title">졸업 미션</h3>
        </div>
        <strong id="mission-result">{isComplete ? "졸업 계획 완성" : `남은 요건 ${unmet.length}개`}</strong>
      </div>
      <p id="mission-description">{createDescription(isComplete, countWarnings(planned.placement_issues))}</p>

      <div id="mission-credits" className="mission-credits">
        {currentCredits.map((item, index) => (
          <CreditBar key={item.id} current={item} planned={plannedCredits[index]} />
        ))}
      </div>

      <div className="mission-start">
        <details id="mission-completed">
          <summary>
            {completedNames.length > 0
              ? `실제 이수 과목 ${completedNames.length}개, ${current.total_credits}학점에서 시작`
              : "등록한 이수 과목이 없습니다"}
          </summary>
          <CourseNames names={completedNames} />
        </details>
        <ul className="mission-legend">
          <li><span className="box done" /> 실제 이수</li>
          <li><span className="box planned" /> 예정</li>
        </ul>
      </div>

      {unmet.length > 0 && (
        <div id="mission-remaining">
          <h4>남은 미션</h4>
          <div id="mission-list" className="mission-list">
            {unmet.map((item) => (
              <MissionItem
                key={item.id}
                catalog={catalog}
                item={item}
                plannedAmount={roundCredits(item.current - findRequirement(current, item.id).current)}
                onPick={onPick}
                onCreate={onCreate}
              />
            ))}
          </div>
        </div>
      )}

      {unknown.length > 0 && (
        <div id="mission-unknown" className="mission-unknown">
          <span className="badge check">확인 필요</span>
          <ul id="mission-unknown-list">
            {unknown.map((item) => <li key={item.id}>{item.name}</li>)}
          </ul>
          <p>수강 계획만으로는 판단할 수 없습니다.</p>
        </div>
      )}
    </section>
  );
}

function createDescription(isComplete, warningCount) {
  if (!isComplete) {
    return "과목 카드를 남은 학기에 배치해 요건을 채워 보세요.";
  }

  const description = "수강 계획으로 확인할 수 있는 졸업 요건을 모두 채웠습니다.";

  if (warningCount > 0) {
    return `${description} 배치 경고 ${warningCount}개는 따로 확인해 주세요.`;
  }

  return description;
}

function CreditBar({ current, planned }) {
  const plannedCredits = roundCredits(planned.current - current.current);
  const widths = getBarWidths(current.current, plannedCredits, current.required);

  return (
    <div>
      <p>
        <strong>{current.label}</strong> 이수 {current.current} + 예정 {plannedCredits} / {current.required}학점
      </p>
      <div className="stacked-bar" aria-hidden="true" data-credit={current.id}>
        <span className="done" style={{ width: `${widths.done}%` }} />
        <span className="planned" style={{ width: `${widths.planned}%` }} />
      </div>
    </div>
  );
}

function MissionItem({ catalog, item, plannedAmount, onPick, onCreate }) {
  const names = getCourseNames(catalog, item);
  const customCategory = CUSTOM_CATEGORIES[item.id];
  const hasChoice = names.length > 0 || customCategory;

  return (
    <details className="mission-item">
      <summary>
        <span>{item.name}</span>
        <small>
          {item.current} / {item.required}{item.unit}
          {plannedAmount > 0 && ` (예정 ${plannedAmount})`}
        </small>
      </summary>

      {item.note && <p>{item.note}</p>}

      <div className="mission-courses">
        {item.options.length > 0 && (
          <p>아래 {item.options.length}과목 중 {item.required}{item.unit} 이수</p>
        )}
        {names.map((name) => (
          <button key={name} type="button" onClick={() => onPick(name, item.id)}>{name}</button>
        ))}
        {customCategory && (
          <button type="button" onClick={() => onCreate(customCategory)}>과목 카드 만들기</button>
        )}
        {!hasChoice && <p>아래 과목 카드에서 골라 채우세요.</p>}
      </div>
    </details>
  );
}

function getCourseNames(catalog, item) {
  if (item.missing.length > 0) {
    return item.missing;
  }

  if (item.options.length > 0) {
    return item.options;
  }

  // 과목이 하나뿐인 요건은 요건 이름이 과목 이름과 같다.
  return catalog.courses.some((course) => course.name === item.name) ? [item.name] : [];
}
