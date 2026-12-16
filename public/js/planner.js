import { create, fillSelect, find } from "./dom.js";
import { getSemesterName, listSemesters, MAX_YEARS } from "./plan.js";
import {
  addCustomCourse,
  catalog,
  completedCodes,
  deleteCustomCourse,
  getCourse,
  getStartSemester,
  moveCourse,
  plannedCodes,
  state,
  toggleForeignLecture,
} from "./state.js";
import { CATEGORIES } from "./transcript.js";

let selectedCode = null;
let lastMove = null;
let placementIssues = [];

export function setupPlanner(onChange) {
  find("#pool-search").addEventListener("input", () => renderPool(onChange));

  find("#max-credits").addEventListener("change", (event) => {
    const value = Number(event.target.value);
    state.maxCredits = Math.min(30, Math.max(1, value || 18));
    onChange();
  });

  find("#add-year").addEventListener("click", () => {
    state.years = Math.min(MAX_YEARS, getLastYear() + 1);
    onChange();
  });

  find("#start-semester").addEventListener("change", (event) => {
    state.startSemester = event.target.value;
    onChange();
  });

  setupCustomForm(onChange);
  setupDrop(find(".course-pool"), null, onChange);
}

function setupCustomForm(onChange) {
  const areas = catalog.requirements.general.areas;

  fillSelect(
    find("#custom-category"),
    CATEGORIES.filter(([value]) => value !== "major"),
    "writing",
  );

  find("#general-names").replaceChildren(
    ...areas.flatMap((area) => area.courses).map((course) => create("option", { value: course.name })),
  );

  // 필수 교양 이름을 고르면 이수 구분도 맞춰 준다.
  find("#custom-name").addEventListener("input", (event) => {
    const area = areas.find((item) => item.courses.some((course) => course.name === event.target.value));

    if (area) {
      find("#custom-category").value = area.id;
    }
  });

  find("#custom-form").addEventListener("submit", (event) => {
    event.preventDefault();

    addCustomCourse(
      find("#custom-name").value.trim(),
      Number(find("#custom-credits").value),
      find("#custom-category").value,
    );

    find("#custom-name").value = "";
    selectedCode = state.customCourses[0].code;
    onChange();
  });
}

export function renderPlanner(onChange) {
  find("#max-credits").value = state.maxCredits;
  find("#add-year").disabled = getLastYear() >= MAX_YEARS;

  fillSelect(
    find("#start-semester"),
    listSemesters(getLastYear()).map((key) => [key, getSemesterName(key)]),
    getStartSemester(),
  );

  renderPool(onChange);
  renderSemesters(onChange);
  fillIssueLists();
  renderMessage();
}

/** 서버에서 검사한 결과를 해당 학기와 과목 카드 아래에 넣는다. */
export function renderPlacementIssues(issues) {
  placementIssues = issues;
  fillIssueLists();
  renderMessage(issues);
}

function fillIssueLists() {
  for (const container of document.querySelectorAll("#semesters .issues")) {
    const { semester, courseName } = container.dataset;

    const messages = placementIssues.filter(
      (issue) =>
        `${issue.year}-${issue.semester}` === semester
        && (issue.course_name ?? "") === courseName,
    );

    container.replaceChildren(
      ...messages.map((issue) =>
        create("li", { className: issue.kind === "standard_semester" ? "note" : "" }, issue.message),
      ),
    );
  }
}

function renderMessage(issues = []) {
  const message = find("#planner-message");

  if (selectedCode) {
    message.textContent = `${getCourse(selectedCode).name}: 넣을 학기를 고르세요.`;
    return;
  }

  if (!lastMove) {
    message.textContent = "과목 카드를 골라 시작하세요.";
    return;
  }

  if (!lastMove.semesterKey) {
    message.textContent = `${lastMove.name}: 계획에서 뺐습니다.`;
    return;
  }

  const prerequisite = issues.find(
    (issue) => issue.kind === "prerequisite" && issue.course_name === lastMove.name,
  );
  const warning = prerequisite ? ` ${prerequisite.message}` : "";

  message.textContent = `${lastMove.name}: ${getSemesterName(lastMove.semesterKey)}에 배치했습니다.${warning}`;
}

/** 남은 미션에서 고른 과목을 선택한다. 학과 과목이 아니면 만들기 양식을 연다. */
export function pickCourse(name, category, onChange) {
  const unavailable = new Set([...completedCodes(), ...plannedCodes()]);
  const course = [...state.customCourses, ...catalog.courses].find(
    (item) => item.name === name && !unavailable.has(item.code),
  );

  if (!course) {
    startCustomCourse(name, category);
    return;
  }

  selectedCode = course.code;
  find("#pool-search").value = "";
  renderPlanner(onChange);
  focusCard(course.code);
}

export function startCustomCourse(name, category) {
  find(".custom-course").open = true;
  find("#custom-name").value = name;
  find("#custom-category").value = category;
  find(name ? "#custom-credits" : "#custom-name").focus();
}

function getLastYear() {
  return Math.max(state.years, Number(getStartSemester()[0]));
}

function focusCard(code, options) {
  find(`.course-card[data-code="${code}"] .card-name`)?.focus(options);
}

function renderPool(onChange) {
  const search = find("#pool-search").value.replaceAll(" ", "").toLowerCase();
  const unavailable = new Set([...completedCodes(), ...plannedCodes()]);

  const courses = [...state.customCourses, ...catalog.courses].filter(
    (course) =>
      !unavailable.has(course.code)
      && course.name.replaceAll(" ", "").toLowerCase().includes(search),
  );

  const cards = courses.map((course) => createCard(course, null, onChange));

  find("#pool-list").replaceChildren(
    ...(cards.length > 0 ? cards : [create("p", { className: "empty" }, "과목이 없습니다.")]),
  );
}

function renderSemesters(onChange) {
  const startSemester = getStartSemester();

  // 지난 학기라도 이미 배치한 과목이 있으면 옮길 수 있게 보여 준다.
  const visibleSemesters = listSemesters(getLastYear()).filter(
    (key) => key >= startSemester || state.plan[key]?.length > 0,
  );

  find("#semesters").replaceChildren(
    ...visibleSemesters.map((key) => createSemester(key, key < startSemester, onChange)),
  );
}

function createSemester(key, isPast, onChange) {
  const courses = (state.plan[key] ?? []).map(getCourse);
  const credits = courses.reduce((sum, course) => sum + course.credits, 0);

  const placeButton = create(
    "button",
    {
      type: "button",
      className: "place-here",
      hidden: selectedCode === null || isPast || state.plan[key]?.includes(selectedCode),
    },
    "여기에 넣기",
  );

  placeButton.addEventListener("click", () => place(selectedCode, key, onChange));

  const element = create(
    "div",
    { className: "semester", dataset: { semester: key } },
    create(
      "div",
      { className: "semester-head" },
      create("strong", {}, getSemesterName(key)),
      create("span", { className: credits > state.maxCredits ? "over-limit" : "" }, `${credits}학점`),
    ),
    isPast
      ? create("p", { className: "past-note" }, "지난 학기입니다. 과목을 남은 학기로 옮겨 주세요.")
      : null,
    createIssueList(key, ""),
    create(
      "div",
      { className: "card-list" },
      ...courses.map((course) => createCard(course, key, onChange)),
    ),
    placeButton,
  );

  if (!isPast) {
    setupDrop(element, key, onChange);
  }

  return element;
}

function createIssueList(semesterKey, courseName) {
  return create("ul", { className: "issues", dataset: { semester: semesterKey, courseName } });
}

/** semesterKey가 있으면 계획에 배치한 예정 과목이다. */
function createCard(course, semesterKey, onChange) {
  const isCustom = !catalog.byCode.has(course.code);
  const standard = describeCourse(course, isCustom);

  const name = create(
    "button",
    { type: "button", className: "card-name", ariaPressed: String(selectedCode === course.code) },
    course.name,
    create("small", {}, `${course.credits}학점 · ${standard}${isRequired(course) ? " · 필수" : ""}`),
  );

  name.addEventListener("click", () => {
    selectedCode = selectedCode === course.code ? null : course.code;
    renderPlanner(onChange);
    focusCard(course.code);
  });

  const card = create(
    "div",
    {
      className: `course-card ${semesterKey ? "is-planned" : ""} ${selectedCode === course.code ? "is-selected" : ""}`,
      draggable: true,
      dataset: { code: course.code },
    },
    name,
  );

  if (semesterKey) {
    name.prepend(create("span", { className: "planned-tag" }, "예정"), " ");

    const foreign = create("input", {
      type: "checkbox",
      checked: state.foreignLectures.includes(course.code),
      ariaLabel: `${course.name} 외국어 강의`,
    });
    foreign.addEventListener("change", () => {
      toggleForeignLecture(course.code, foreign.checked);
      onChange();
    });

    card.append(create("label", { className: "foreign-toggle" }, foreign, " 외국어"));

    const remove = create("button", { type: "button", ariaLabel: `${course.name} 빼기` }, "×");
    remove.addEventListener("click", () => place(course.code, null, onChange));
    card.append(remove, createIssueList(semesterKey, course.name));
  } else if (isCustom) {
    const remove = create("button", { type: "button", ariaLabel: `${course.name} 삭제` }, "×");
    remove.addEventListener("click", () => {
      deleteCustomCourse(course.code);
      selectedCode = null;
      onChange();
    });
    card.append(remove);
  }

  card.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/plain", course.code);
    event.dataTransfer.effectAllowed = "move";
  });

  return card;
}

function setupDrop(element, semesterKey, onChange) {
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    element.classList.add("is-over");
  });

  element.addEventListener("dragleave", (event) => {
    if (!element.contains(event.relatedTarget)) {
      element.classList.remove("is-over");
    }
  });

  element.addEventListener("drop", (event) => {
    event.preventDefault();
    element.classList.remove("is-over");
    place(event.dataTransfer.getData("text/plain"), semesterKey, onChange);
  });
}

function place(code, semesterKey, onChange) {
  const course = getCourse(code);

  if (!course) {
    return;
  }

  moveCourse(code, semesterKey);
  lastMove = { name: course.name, semesterKey };
  selectedCode = null;
  onChange();
  focusCard(code, { preventScroll: true });
}

function describeCourse(course, isCustom) {
  if (isCustom) {
    return CATEGORIES.find(([value]) => value === course.category)[1];
  }

  return course.year ? `${course.year}-${course.semester}` : "공대 공통";
}

function isRequired(course) {
  return course.category === "required" || course.category === "internal_required";
}
