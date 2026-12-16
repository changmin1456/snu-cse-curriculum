import { useMemo, useState } from "react";

import { createLayout, NODE_HEIGHT, NODE_WIDTH } from "../lib/graph-layout.js";
import { createPath, followEdges, splitName } from "../lib/graph-path.js";
import { getSemesterName } from "../lib/plan.js";
import { getCompletedCodes, getPlannedCodes } from "../lib/record.js";
import { TabPanel } from "./Tabs.jsx";

export function GraphPanel({ isOpen, catalog, record }) {
  const [showsSuggested, setShowsSuggested] = useState(true);
  const [selectedCode, setSelectedCode] = useState(null);

  const graph = useMemo(() => createGraph(catalog, showsSuggested), [catalog, showsSuggested]);

  const completedCodes = getCompletedCodes(record);
  const plannedCodes = getPlannedCodes(record);

  const before = followEdges(graph.edges, selectedCode, "to", "from");
  const after = followEdges(graph.edges, selectedCode, "from", "to");
  const hasSelection = before.size + after.size > 0;

  const select = (code) => setSelectedCode(selectedCode === code ? null : code);

  const getClassNames = (course) => {
    const names = [];

    if (completedCodes.has(course.code)) {
      names.push("done");
    } else if (plannedCodes.has(course.code)) {
      names.push("planned");
    }

    if (course.code === selectedCode) {
      names.push("is-selected", "is-related");
    } else if (before.has(course.code) || after.has(course.code)) {
      names.push("is-related");
    }

    return names.join(" ");
  };

  // 먼저 들을 과목끼리, 이어지는 과목끼리만 선을 강조한다.
  const isOnPath = (codes, edge) =>
    [edge.from, edge.to].every((code) => code === selectedCode || codes.has(code));

  const isRelated = (edge) => hasSelection && (isOnPath(before, edge) || isOnPath(after, edge));

  return (
    <TabPanel name="graph" isOpen={isOpen}>
      <div className="section-title">
        <h2>선수 관계</h2>
        <p>과목을 누르면 먼저 들을 과목과 이어지는 과목을 보여 줍니다.</p>
      </div>

      <ul className="legend">
        <li><span className="line official" /> 학부 교과목 설명에 나온 선수 지식</li>
        <li><span className="line suggested" /> 권장 순서 (공식 아님)</li>
        <li><span className="box done" /> 이수</li>
        <li><span className="box planned" /> 계획</li>
        <li className="legend-toggle">
          <label>
            <input
              id="show-suggested"
              type="checkbox"
              checked={showsSuggested}
              onChange={(event) => {
                setShowsSuggested(event.target.checked);
                setSelectedCode(null);
              }}
            />{" "}
            권장 순서도 보기
          </label>
        </li>
      </ul>

      <div id="graph" className="graph">
        <svg
          role="group"
          aria-label="과목 선수 관계 그래프"
          className={hasSelection ? "has-selection" : ""}
          viewBox={`0 0 ${graph.layout.width} ${graph.layout.height}`}
          style={{ maxWidth: graph.layout.width, minWidth: graph.layout.width * 0.9 }}
        >
          <marker
            id="arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
          </marker>

          {graph.layout.columns.map(({ key, x }) => (
            <text key={key} x={x + NODE_WIDTH / 2} y="24" className="column-title">{getSemesterName(key)}</text>
          ))}

          {graph.routes.map(({ edge, line }) => (
            <path
              key={`${edge.from}-${edge.to}`}
              d={line}
              className={`edge ${edge.type} ${isRelated(edge) ? "is-related" : ""}`}
              markerEnd="url(#arrow)"
              data-from={edge.from}
              data-to={edge.to}
            />
          ))}

          {graph.linkedCourses.map((course) => (
            <Node
              key={course.code}
              course={course}
              position={graph.layout.items.get(course.code)}
              className={getClassNames(course)}
              isSelected={course.code === selectedCode}
              onSelect={() => select(course.code)}
            />
          ))}
        </svg>
      </div>

      <div id="graph-detail" className="graph-detail card" aria-live="polite">
        <CourseDetail catalog={catalog} course={catalog.byCode.get(selectedCode)} />
      </div>

      <div className="unlinked">
        <h3>선수 관계가 표시되지 않은 과목</h3>
        <div id="unlinked-courses" className="chip-list">
          {graph.unlinkedCourses.map((course) => (
            <button
              key={course.code}
              type="button"
              className={`course-chip ${getClassNames(course)}`}
              data-code={course.code}
              aria-pressed={course.code === selectedCode}
              onClick={() => select(course.code)}
            >
              {getLabel(course)}
            </button>
          ))}
        </div>
      </div>
    </TabPanel>
  );
}

function createGraph(catalog, showsSuggested) {
  const edges = catalog.prerequisites.filter((edge) => showsSuggested || edge.type === "official");
  const linkedCodes = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const courses = catalog.courses.filter((course) => course.year);
  const linkedCourses = courses.filter((course) => linkedCodes.has(course.code));
  const layout = createLayout(linkedCourses, edges);

  // 공식 선이 위에 보이도록 권장 선을 먼저 그린다.
  const routes = [...layout.routes]
    .sort((a, b) => b.edge.type.localeCompare(a.edge.type))
    .map(({ edge, path }) => ({ edge, line: createPath(path) }));

  return {
    edges,
    layout,
    routes,
    linkedCourses,
    unlinkedCourses: courses.filter((course) => !linkedCodes.has(course.code)),
  };
}

function Node({ course, position, className, isSelected, onSelect }) {
  const lines = splitName(getLabel(course));

  const handleKey = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <g
      className={`node ${className}`}
      transform={`translate(${position.x} ${position.y})`}
      tabIndex="0"
      role="button"
      aria-label={course.name}
      aria-pressed={isSelected}
      data-code={course.code}
      onClick={onSelect}
      onKeyDown={handleKey}
    >
      <rect width={NODE_WIDTH} height={NODE_HEIGHT} rx="8" />
      <text x={NODE_WIDTH / 2}>
        {lines.map((line, index) => (
          <tspan
            key={line}
            x={NODE_WIDTH / 2}
            y={NODE_HEIGHT / 2 + 4 + (index - (lines.length - 1) / 2) * 15}
          >
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function CourseDetail({ catalog, course }) {
  if (!course) {
    return "과목을 선택하세요. *는 전공필수입니다.";
  }

  const before = catalog.prerequisites.filter((edge) => edge.to === course.code);

  return (
    <>
      <h3>{course.name} ({course.credits}학점, {course.code})</h3>
      <p>{course.description || "학부 사이트에 과목 설명이 없습니다."}</p>

      {before.length > 0 ? (
        <ul>
          {before.map((edge) => (
            <li key={edge.from}>
              {catalog.byCode.get(edge.from).name} -{" "}
              {edge.type === "official" ? `교과목 설명: "${edge.evidence}"` : "권장 순서 (공식 아님)"}
            </li>
          ))}
        </ul>
      ) : (
        <p>먼저 들을 과목으로 표시된 과목이 없습니다.</p>
      )}
    </>
  );
}

function getLabel(course) {
  return course.category === "required" ? `${course.name} *` : course.name;
}
