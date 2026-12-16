import { CATEGORIES } from "../lib/options.js";

const REQUIRED_CATEGORIES = ["required", "internal_required"];

/** semesterKey가 있으면 계획에 배치한 예정 과목이다. */
export function CourseCard({ course, isCustom, semesterKey = null, isForeign = false, issues = [], actions }) {
  const isPlanned = semesterKey !== null;
  const isSelected = actions.selectedCode === course.code;
  const isRequired = REQUIRED_CATEGORIES.includes(course.category);

  const classNames = ["course-card"];

  if (isPlanned) {
    classNames.push("is-planned");
  }

  if (isSelected) {
    classNames.push("is-selected");
  }

  const startDrag = (event) => {
    event.dataTransfer.setData("text/plain", course.code);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <div className={classNames.join(" ")} data-code={course.code} draggable onDragStart={startDrag}>
      <button
        type="button"
        className="card-name"
        aria-pressed={isSelected}
        onClick={() => actions.onSelect(course.code)}
      >
        {isPlanned && <><span className="planned-tag">예정</span>{" "}</>}
        {course.name}
        <small>{course.credits}학점 · {describe(course, isCustom)}{isRequired && " · 필수"}</small>
      </button>

      {isPlanned && (
        <>
          <label className="foreign-toggle">
            <input
              type="checkbox"
              aria-label={`${course.name} 외국어 강의`}
              checked={isForeign}
              onChange={(event) => actions.onForeignChange(course.code, event.target.checked)}
            />{" "}
            외국어
          </label>
          <button type="button" aria-label={`${course.name} 빼기`} onClick={() => actions.onPlace(course.code, null)}>
            ×
          </button>
          <IssueList issues={issues} />
        </>
      )}

      {!isPlanned && isCustom && (
        <button type="button" aria-label={`${course.name} 삭제`} onClick={() => actions.onDelete(course.code)}>
          ×
        </button>
      )}
    </div>
  );
}

export function IssueList({ issues }) {
  return (
    <ul className="issues">
      {issues.map((issue) => (
        <li key={issue.message} className={issue.kind === "standard_semester" ? "note" : ""}>{issue.message}</li>
      ))}
    </ul>
  );
}

function describe(course, isCustom) {
  if (isCustom) {
    return CATEGORIES.find(([value]) => value === course.category)[1];
  }

  return course.year ? `${course.year}-${course.semester}` : "공대 공통";
}
