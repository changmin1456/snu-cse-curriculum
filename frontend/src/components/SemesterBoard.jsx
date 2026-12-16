import { useEffect, useState } from "react";

import { getSemesterName, listSemesters, MAX_YEARS } from "../lib/plan.js";
import { getCourse, getLastYear, getStartSemester } from "../lib/record.js";
import { CourseCard, IssueList } from "./CourseCard.jsx";
import { DropArea } from "./DropArea.jsx";
import { Select } from "./Select.jsx";

const DEFAULT_MAX_CREDITS = 18;

export function SemesterBoard({ catalog, record, updateRecord, issues, cardActions }) {
  const startSemester = getStartSemester(record);
  const lastYear = getLastYear(record);
  const semesters = listSemesters(lastYear);

  // 지난 학기라도 이미 배치한 과목이 있으면 옮길 수 있게 보여 준다.
  const visibleSemesters = semesters.filter(
    (key) => key >= startSemester || record.plan[key]?.length > 0,
  );

  return (
    <div>
      <div className="planner-tools">
        <label>
          남은 학기 시작{" "}
          <Select
            id="start-semester"
            options={semesters.map((key) => [key, getSemesterName(key)])}
            value={startSemester}
            onChange={(event) => updateRecord({ startSemester: event.target.value })}
          />
        </label>
        <label>
          학기당 최대 학점{" "}
          <MaxCreditsInput
            value={record.maxCredits}
            onChange={(maxCredits) => updateRecord({ maxCredits })}
          />
        </label>
        <button
          id="add-year"
          type="button"
          disabled={lastYear >= MAX_YEARS}
          onClick={() => updateRecord({ years: lastYear + 1 })}
        >
          학년 추가
        </button>
      </div>

      <div id="semesters" className="semesters">
        {visibleSemesters.map((key) => (
          <Semester
            key={key}
            semesterKey={key}
            isPast={key < startSemester}
            catalog={catalog}
            record={record}
            issues={issues.filter((issue) => `${issue.year}-${issue.semester}` === key)}
            cardActions={cardActions}
          />
        ))}
      </div>
    </div>
  );
}

/** 입력하는 동안에는 빈칸도 허용하고, 칸을 벗어날 때 1~30으로 맞춘다. */
function MaxCreditsInput({ value, onChange }) {
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  const apply = () => {
    const credits = Math.min(30, Math.max(1, Number(text) || DEFAULT_MAX_CREDITS));

    setText(String(credits));
    onChange(credits);
  };

  return (
    <input
      id="max-credits"
      type="number"
      min="1"
      max="30"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={apply}
      onKeyDown={(event) => event.key === "Enter" && apply()}
    />
  );
}

function Semester({ semesterKey, isPast, catalog, record, issues, cardActions }) {
  const codes = record.plan[semesterKey] ?? [];
  const courses = codes.map((code) => getCourse(catalog, record, code)).filter(Boolean);
  const credits = courses.reduce((sum, course) => sum + course.credits, 0);

  const { selectedCode } = cardActions;
  const canPlace = selectedCode !== null && !isPast && !codes.includes(selectedCode);

  const place = (code) => {
    if (!isPast) {
      cardActions.onPlace(code, semesterKey);
    }
  };

  return (
    <DropArea className="semester" data-semester={semesterKey} onDrop={place}>
      <div className="semester-head">
        <strong>{getSemesterName(semesterKey)}</strong>
        <span className={credits > record.maxCredits ? "over-limit" : ""}>{credits}학점</span>
      </div>

      {isPast && <p className="past-note">지난 학기입니다. 과목을 남은 학기로 옮겨 주세요.</p>}
      <IssueList issues={issues.filter((issue) => issue.course_name === null)} />

      <div className="card-list">
        {courses.map((course) => (
          <CourseCard
            key={course.code}
            course={course}
            isCustom={!catalog.byCode.has(course.code)}
            semesterKey={semesterKey}
            isForeign={record.foreignLectures.includes(course.code)}
            issues={issues.filter((issue) => issue.course_name === course.name)}
            actions={cardActions}
          />
        ))}
      </div>

      {canPlace && (
        <button type="button" className="place-here" onClick={() => place(selectedCode)}>여기에 넣기</button>
      )}
    </DropArea>
  );
}
