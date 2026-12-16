import { useState } from "react";

import { postJson } from "../lib/api.js";
import { findRemainingSemester, getSemesterName } from "../lib/plan.js";
import { getCompletedCodes, getPlannedCodes, getStartSemester, moveCourse } from "../lib/record.js";
import { TabPanel } from "./Tabs.jsx";

export function RecommendPanel({ isOpen, catalog, record, setRecord }) {
  const [job, setJob] = useState("");
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const plannedCodes = getPlannedCodes(record);

  const submit = async (event) => {
    event.preventDefault();
    setIsLoading(true);
    setResult(null);
    setMessage("과목을 고르는 중입니다. 잠시 기다려 주세요.");

    try {
      setResult(
        await postJson("/api/recommendations", {
          job: job.trim(),
          completed_codes: [...getCompletedCodes(record)],
        }),
      );
      setMessage("");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const addToPlan = (course) => {
    setRecord((current) => {
      const semesterKey = findRemainingSemester(getStandardSemester(course), getStartSemester(current));
      const years = Math.max(current.years, Number(semesterKey[0]));

      return { ...moveCourse(current, course.code, semesterKey), years };
    });
  };

  return (
    <TabPanel name="recommend" isOpen={isOpen}>
      <div className="section-title">
        <h2>AI 과목 추천</h2>
        <p>희망 직무와 이수한 과목 이름만 AI에 보냅니다. 성적은 보내지 않습니다.</p>
      </div>

      <form id="recommend-form" className="recommend-form" onSubmit={submit}>
        <label>
          희망 직무
          <input
            id="job"
            list="job-names"
            required
            pattern=".*\S.*"
            maxLength="100"
            placeholder="예: 백엔드 개발자"
            autoComplete="off"
            value={job}
            onChange={(event) => setJob(event.target.value)}
          />
        </label>
        <datalist id="job-names">
          {catalog.jobs.map((name) => <option key={name} value={name} />)}
        </datalist>
        <button id="recommend-button" className="primary" disabled={isLoading}>추천받기</button>
      </form>

      <div id="recommend-result" aria-live="polite">
        {message}

        {result && (
          <>
            <p className="recommend-message">{result.message}</p>
            <p><strong>{result.summary}</strong></p>

            {result.courses.map((course) => {
              const isPlanned = plannedCodes.has(course.code);
              const standard = getStandardSemester(catalog.byCode.get(course.code));

              return (
                <div key={course.code} className="recommendation">
                  <div>
                    <h3>{course.name}</h3>
                    <p>{course.reason}</p>
                    <small>{course.credits}학점 · 표준 {getSemesterName(standard)}</small>
                  </div>
                  <button
                    type="button"
                    disabled={isPlanned}
                    onClick={() => addToPlan(catalog.byCode.get(course.code))}
                  >
                    {isPlanned ? "계획에 있음" : "계획에 넣기"}
                  </button>
                </div>
              );
            })}
          </>
        )}
      </div>
    </TabPanel>
  );
}

function getStandardSemester(course) {
  return `${course.year}-${course.semester}`;
}
