import { postJson } from "./api.js";
import { create, find } from "./dom.js";
import { findRemainingSemester, getSemesterName } from "./plan.js";
import {
  catalog,
  completedCodes,
  getStartSemester,
  moveCourse,
  plannedCodes,
  state,
} from "./state.js";

let lastResult = null;

export function setupRecommend(onChange) {
  find("#job-names").replaceChildren(
    ...catalog.jobs.map((job) => create("option", { value: job })),
  );

  find("#recommend-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = find("#recommend-button");
    const container = find("#recommend-result");

    button.disabled = true;
    container.textContent = "과목을 고르는 중입니다. 잠시 기다려 주세요.";

    try {
      lastResult = await postJson("/api/recommendations", {
        job: find("#job").value.trim(),
        completed_codes: [...completedCodes()],
      });
      renderRecommend(onChange);
    } catch (error) {
      container.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

export function renderRecommend(onChange) {
  if (!lastResult) {
    return;
  }

  const planned = plannedCodes();

  find("#recommend-result").replaceChildren(
    create("p", { className: "recommend-message" }, lastResult.message),
    create("p", {}, create("strong", {}, lastResult.summary)),
    ...lastResult.courses.map((course) => createItem(course, planned.has(course.code), onChange)),
  );
}

function createItem(course, isPlanned, onChange) {
  const standard = catalog.byCode.get(course.code);
  const button = create("button", { type: "button", disabled: isPlanned }, isPlanned ? "계획에 있음" : "계획에 넣기");

  button.addEventListener("click", () => {
    const semesterKey = findRemainingSemester(
      `${standard.year}-${standard.semester}`,
      getStartSemester(),
    );

    state.years = Math.max(state.years, Number(semesterKey[0]));
    moveCourse(course.code, semesterKey);
    onChange();
  });

  return create(
    "div",
    { className: "recommendation" },
    create(
      "div",
      {},
      create("h3", {}, course.name),
      create("p", {}, course.reason),
      create("small", {}, `${course.credits}학점 · 표준 ${getSemesterName(`${standard.year}-${standard.semester}`)}`),
    ),
    button,
  );
}
