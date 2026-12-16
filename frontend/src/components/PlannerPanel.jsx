import { useEffect, useRef, useState } from "react";

import { getSemesterName } from "../lib/plan.js";
import {
  addCustomCourse,
  deleteCustomCourse,
  getCompletedCodes,
  getCourse,
  getPlannedCodes,
  hasCourses,
  moveCourse,
  setForeignLecture,
} from "../lib/record.js";
import { CoursePool } from "./CoursePool.jsx";
import { countWarnings, Mission } from "./Mission.jsx";
import { GpaRow, findRequirement, RequirementDetails, Warnings } from "./RequirementDetails.jsx";
import { SemesterBoard } from "./SemesterBoard.jsx";
import { TabPanel } from "./Tabs.jsx";

const EMPTY_FORM = { isOpen: false, name: "", credits: "3", category: "writing" };

export function PlannerPanel({ isOpen, catalog, record, setRecord, updateRecord, graduation, simulation }) {
  const [selectedCode, setSelectedCode] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [search, setSearch] = useState("");
  const [customForm, setCustomForm] = useState(EMPTY_FORM);
  const [focusTarget, setFocusTarget] = useState(null);
  const panel = useRef(null);

  // 카드는 다른 칸으로 옮겨지면 새로 그려지므로, 그린 뒤에 초점을 되돌린다.
  useEffect(() => {
    if (focusTarget) {
      panel.current
        .querySelector(focusTarget.selector)
        ?.focus({ preventScroll: focusTarget.keepsScroll });
    }
  }, [focusTarget]);

  const focusCard = (code, keepsScroll) => {
    setFocusTarget({ selector: `.course-card[data-code="${code}"] .card-name`, keepsScroll });
  };

  const placeCourse = (code, semesterKey) => {
    const course = getCourse(catalog, record, code);

    if (!course) {
      return;
    }

    setRecord((current) => moveCourse(current, code, semesterKey));
    setLastMove({ name: course.name, semesterKey });
    setSelectedCode(null);
    focusCard(code, true);
  };

  const openCustomForm = (name, category) => {
    setCustomForm({ ...customForm, isOpen: true, name, category });
    setFocusTarget({ selector: name ? "#custom-credits" : "#custom-name", keepsScroll: false });
  };

  /** 남은 미션에서 고른 과목을 선택한다. 학과 과목이 아니면 만들기 양식을 연다. */
  const pickCourse = (name, category) => {
    const unavailable = new Set([...getCompletedCodes(record), ...getPlannedCodes(record)]);
    const course = [...record.customCourses, ...catalog.courses].find(
      (item) => item.name === name && !unavailable.has(item.code),
    );

    if (!course) {
      openCustomForm(name, category);
      return;
    }

    setSelectedCode(course.code);
    setSearch("");
    focusCard(course.code, false);
  };

  const createCustomCourse = () => {
    const course = {
      code: `custom:${crypto.randomUUID?.() ?? Date.now()}`,
      name: customForm.name.trim(),
      credits: Number(customForm.credits),
      category: customForm.category,
    };

    setRecord((current) => addCustomCourse(current, course));
    setCustomForm({ ...customForm, name: "" });
    setSelectedCode(course.code);
  };

  const cardActions = {
    selectedCode,
    onSelect: (code) => setSelectedCode(selectedCode === code ? null : code),
    onPlace: placeCourse,
    onForeignChange: (code, isForeign) => {
      setRecord((current) => setForeignLecture(current, code, isForeign));
    },
    onDelete: (code) => {
      setRecord((current) => deleteCustomCourse(current, code));
      setSelectedCode(null);
    },
  };

  const issues = simulation?.placement_issues ?? [];

  return (
    <TabPanel name="planner" isOpen={isOpen}>
      <div ref={panel}>
        <div className="section-title">
          <h2>수강 설계</h2>
          <p>과목을 학기로 끌어다 놓으세요. 과목을 누른 뒤 학기의 '여기에 넣기'를 눌러도 됩니다.</p>
        </div>

        {simulation && (
          <Mission
            catalog={catalog}
            record={record}
            current={graduation}
            planned={simulation}
            onPick={pickCourse}
            onCreate={(category) => openCustomForm("", category)}
          />
        )}

        <div className="planner">
          <CoursePool
            catalog={catalog}
            record={record}
            search={search}
            onSearch={setSearch}
            customForm={customForm}
            onCustomFormChange={(changes) => setCustomForm((current) => ({ ...current, ...changes }))}
            onCreate={createCustomCourse}
            cardActions={cardActions}
          />
          <SemesterBoard
            catalog={catalog}
            record={record}
            updateRecord={updateRecord}
            issues={issues}
            cardActions={cardActions}
          />
        </div>

        <div className="section-title">
          <h2>졸업 시뮬레이션</h2>
          <p>
            이수 과목에 위 계획을 더한 세부 결과입니다. 예정 과목은 모두 통과한다고 가정하고,
            생명존중 교육과 졸업논문은 '졸업 요건'에서 체크한 대로 계산합니다.
          </p>
        </div>

        {simulation && (
          <div id="simulation-result">
            {hasCourses(record) ? (
              <GpaRow result={simulation} />
            ) : (
              <div className="guide"><p>과목을 학기에 넣으면 결과를 확인할 수 있어요.</p></div>
            )}
            <Warnings warnings={simulation.warnings} />
            <RequirementDetails result={simulation} showsStatus={hasCourses(record)} />
          </div>
        )}

        <div className="mission-bar">
          <strong id="mission-status">{simulation && createStatus(simulation)}</strong>
          <span id="planner-message" role="status">
            {createMessage(getCourse(catalog, record, selectedCode), lastMove, issues)}
          </span>
        </div>
      </div>
    </TabPanel>
  );
}

function createStatus(simulation) {
  const total = findRequirement(simulation, "total");
  const unmetCount = simulation.requirements.filter((item) => item.status === "unmet").length;
  const warningCount = countWarnings(simulation.placement_issues);

  const parts = [
    `계획 기준 ${total.current} / ${total.required}학점`,
    simulation.is_plan_complete ? "졸업 계획 완성" : `남은 요건 ${unmetCount}개`,
  ];

  if (warningCount > 0) {
    parts.push(`배치 경고 ${warningCount}개`);
  }

  return parts.join(" · ");
}

function createMessage(selectedCourse, lastMove, issues) {
  if (selectedCourse) {
    return `${selectedCourse.name}: 넣을 학기를 고르세요.`;
  }

  if (!lastMove) {
    return "과목 카드를 골라 시작하세요.";
  }

  if (!lastMove.semesterKey) {
    return `${lastMove.name}: 계획에서 뺐습니다.`;
  }

  const prerequisite = issues.find(
    (issue) =>
      issue.kind === "prerequisite"
      && issue.course_name === lastMove.name
      && `${issue.year}-${issue.semester}` === lastMove.semesterKey,
  );
  const message = `${lastMove.name}: ${getSemesterName(lastMove.semesterKey)}에 배치했습니다.`;

  return prerequisite ? `${message} ${prerequisite.message}` : message;
}
