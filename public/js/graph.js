import { create, find } from "./dom.js";
import { createLayout, getCenter, NODE_HEIGHT, NODE_WIDTH } from "./graph-layout.js";
import { catalog, completedCodes, plannedCodes } from "./state.js";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const LINE_LENGTH = 10;

let selectedCode = null;

export function setupGraph() {
  find("#show-suggested").addEventListener("change", () => {
    selectedCode = null;
    renderGraph();
  });
}

export function renderGraph() {
  const edges = getVisibleEdges();
  const linkedCodes = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const courses = catalog.courses.filter((course) => course.year);

  renderLinkedCourses(courses.filter((course) => linkedCodes.has(course.code)), edges);

  find("#unlinked-courses").replaceChildren(
    ...courses.filter((course) => !linkedCodes.has(course.code)).map(createChip),
  );

  highlight();
}

function getVisibleEdges() {
  const showSuggested = find("#show-suggested").checked;

  return catalog.prerequisites.filter((edge) => showSuggested || edge.type === "official");
}

function renderLinkedCourses(courses, edges) {
  const layout = createLayout(courses, edges);

  const svg = createSvg("svg", {
    role: "group",
    "aria-label": "과목 선수 관계 그래프",
    viewBox: `0 0 ${layout.width} ${layout.height}`,
  });

  svg.style.maxWidth = `${layout.width}px`;
  svg.style.minWidth = `${layout.width * 0.9}px`;
  svg.append(createArrow());

  for (const { key, x } of layout.columns) {
    const [year, semester] = key.split("-");
    const title = createSvg("text", { x: x + NODE_WIDTH / 2, y: 24, class: "column-title" });

    title.textContent = `${year}학년 ${semester}학기`;
    svg.append(title);
  }

  // 공식 선이 위에 보이도록 권장 선을 먼저 그린다.
  const routes = [...layout.routes].sort((a, b) => b.edge.type.localeCompare(a.edge.type));

  svg.append(...routes.map(createEdge));
  svg.append(...courses.map((course) => createNode(course, layout.items.get(course.code))));

  find("#graph").replaceChildren(svg);
}

function createNode(course, { x, y }) {
  const node = createSvg("g", {
    class: `node ${getStatus(course)}`,
    transform: `translate(${x} ${y})`,
    tabindex: 0,
    role: "button",
    "aria-label": course.name,
    "data-code": course.code,
  });

  const lines = splitName(getLabel(course));
  const text = createSvg("text", { x: NODE_WIDTH / 2 });

  lines.forEach((line, index) => {
    const y = NODE_HEIGHT / 2 + 4 + (index - (lines.length - 1) / 2) * 15;
    const part = createSvg("tspan", { x: NODE_WIDTH / 2, y });

    part.textContent = line;
    text.append(part);
  });

  node.append(createSvg("rect", { width: NODE_WIDTH, height: NODE_HEIGHT, rx: 8 }), text);
  node.addEventListener("click", () => select(course.code));
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(course.code);
    }
  });

  return node;
}

function createChip(course) {
  const chip = create(
    "button",
    {
      type: "button",
      className: `course-chip ${getStatus(course)}`,
      dataset: { code: course.code },
    },
    getLabel(course),
  );

  chip.addEventListener("click", () => select(course.code));

  return chip;
}

function getStatus(course) {
  if (completedCodes().has(course.code)) {
    return "done";
  }

  return plannedCodes().has(course.code) ? "planned" : "";
}

function getLabel(course) {
  return course.category === "required" ? `${course.name} *` : course.name;
}

/** 긴 과목명은 되도록 띄어쓰기에서 두 줄로 나눈다. */
function splitName(name) {
  if (name.length <= LINE_LENGTH) {
    return [name];
  }

  const middle = name.length / 2;
  const spaces = [...name.matchAll(/ /g)]
    .map((match) => match.index)
    .filter((index) => name[index + 1] !== "*");

  const nearest = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  const position = nearest ?? Math.ceil(middle);

  return [name.slice(0, position), name.slice(position).trim()];
}

function createEdge({ edge, path }) {
  const start = path[0];
  const end = path.at(-1);
  let line = `M ${start.x + NODE_WIDTH} ${getCenter(start)}`;

  if (start.column === end.column) {
    // 같은 학기 과목은 오른쪽으로 돌아서 잇는다.
    const right = start.x + NODE_WIDTH;
    line += ` C ${right + 26} ${getCenter(start)}, ${right + 26} ${getCenter(end)}, ${right + 2} ${getCenter(end)}`;
  } else {
    for (let index = 1; index < path.length; index += 1) {
      const previousX = path[index - 1].x + NODE_WIDTH;
      const previousY = getCenter(path[index - 1]);
      const { x } = path[index];
      const y = getCenter(path[index]);
      const middle = (previousX + x) / 2;

      line += ` C ${middle} ${previousY}, ${middle} ${y}, ${path[index] === end ? x - 2 : x} ${y}`;

      if (path[index] !== end) {
        line += ` H ${x + NODE_WIDTH}`;
      }
    }
  }

  return createSvg("path", {
    d: line,
    class: `edge ${edge.type}`,
    "marker-end": "url(#arrow)",
    "data-from": edge.from,
    "data-to": edge.to,
  });
}

function createArrow() {
  const marker = createSvg("marker", {
    id: "arrow",
    viewBox: "0 0 8 8",
    refX: 7,
    refY: 4,
    markerWidth: 7,
    markerHeight: 7,
    markerUnits: "userSpaceOnUse",
    orient: "auto",
  });

  marker.append(createSvg("path", { d: "M 0 0 L 8 4 L 0 8 z", fill: "context-stroke" }));

  return marker;
}

function select(code) {
  selectedCode = selectedCode === code ? null : code;
  highlight();
}

function highlight() {
  const before = followEdges(selectedCode, "to", "from");
  const after = followEdges(selectedCode, "from", "to");
  const isInGraph = before.size + after.size > 0;

  find("#graph svg").classList.toggle("has-selection", isInGraph);

  for (const item of document.querySelectorAll(".node, .course-chip")) {
    const { code } = item.dataset;
    const isSelected = code === selectedCode;

    item.classList.toggle("is-selected", isSelected);
    item.classList.toggle("is-related", isSelected || before.has(code) || after.has(code));
    item.setAttribute("aria-pressed", isSelected);
  }

  // 먼저 들을 과목끼리, 이어지는 과목끼리만 선을 강조한다.
  const isOnPath = (codes, { from, to }) =>
    [from, to].every((code) => code === selectedCode || codes.has(code));

  for (const edge of document.querySelectorAll(".edge")) {
    edge.classList.toggle(
      "is-related",
      isInGraph && (isOnPath(before, edge.dataset) || isOnPath(after, edge.dataset)),
    );
  }

  renderDetail();
}

/** 선택한 과목에서 한 방향으로 이어지는 과목을 모두 찾는다. */
function followEdges(code, startKey, endKey) {
  const found = new Set();
  const waiting = [code];

  while (waiting.length > 0) {
    const current = waiting.pop();

    for (const edge of getVisibleEdges()) {
      if (edge[startKey] === current && !found.has(edge[endKey])) {
        found.add(edge[endKey]);
        waiting.push(edge[endKey]);
      }
    }
  }

  return found;
}

function renderDetail() {
  const detail = find("#graph-detail");
  const course = catalog.byCode.get(selectedCode);

  if (!course) {
    detail.textContent = "과목을 선택하세요. *는 전공필수입니다.";
    return;
  }

  const before = catalog.prerequisites.filter((edge) => edge.to === course.code);

  const items = before.map((edge) => {
    const name = catalog.byCode.get(edge.from).name;
    const basis = edge.type === "official" ? `교과목 설명: "${edge.evidence}"` : "권장 순서 (공식 아님)";

    return create("li", {}, `${name} - ${basis}`);
  });

  detail.replaceChildren(
    create("h3", {}, `${course.name} (${course.credits}학점, ${course.code})`),
    create("p", {}, course.description || "학부 사이트에 과목 설명이 없습니다."),
    items.length > 0 ? create("ul", {}, ...items) : create("p", {}, "먼저 들을 과목으로 표시된 과목이 없습니다."),
  );
}

function createSvg(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NAMESPACE, tag);

  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }

  return element;
}
