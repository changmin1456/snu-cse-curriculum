import { getBarWidths, getCreditItems, roundCredits } from "./credits.js";
import { create, find } from "./dom.js";
import { pickCourse, startCustomCourse } from "./planner.js";
import { catalog, isPassed, state } from "./state.js";

// 과목 이름이 정해지지 않은 교양 요건은 이 구분으로 카드를 만든다.
const CUSTOM_CATEGORIES = {
  language: "language",
  science: "science",
  worlds: "world:언어와 문학",
};

// 다시 그려도 펼친 미션이 닫히지 않도록 기억한다.
const opened = new Set();

/** 현재 요건과 계획 기준 요건의 차이를 예정 학점으로 보여 준다. */
export function renderMission(current, planned, onChange) {
  const unmet = planned.requirements.filter((item) => item.status === "unmet");
  const unknown = planned.requirements.filter((item) => item.status === "check");
  const warningCount = countWarnings(planned.placement_issues);

  const currentCredits = getCreditItems(current);
  const plannedCredits = getCreditItems(planned);

  renderTitle(planned.is_plan_complete, unmet.length, warningCount);

  find("#mission-credits").replaceChildren(
    ...currentCredits.map((item, index) => createCreditBar(item, plannedCredits[index])),
  );

  renderCompletedCourses(current.total_credits);

  find("#mission-list").replaceChildren(
    ...unmet.map((item) => createMission(item, getRequirement(current, item.id), onChange)),
  );
  find("#mission-remaining").hidden = unmet.length === 0;

  find("#mission-unknown").hidden = unknown.length === 0;
  find("#mission-unknown-list").replaceChildren(
    ...unknown.map((item) => create("li", {}, item.name)),
  );

  const total = getRequirement(planned, "total");
  const remaining = planned.is_plan_complete ? "졸업 계획 완성" : `남은 요건 ${unmet.length}개`;
  const warning = warningCount > 0 ? ` · 배치 경고 ${warningCount}개` : "";

  find("#mission-status").textContent = `계획 기준 ${total.current} / ${total.required}학점 · ${remaining}${warning}`;
}

function renderTitle(isComplete, unmetCount, warningCount) {
  find("#mission").classList.toggle("is-complete", isComplete);
  find("#mission-result").textContent = isComplete ? "졸업 계획 완성" : `남은 요건 ${unmetCount}개`;

  let description = "과목 카드를 남은 학기에 배치해 요건을 채워 보세요.";

  if (isComplete) {
    description = "수강 계획으로 확인할 수 있는 졸업 요건을 모두 채웠습니다.";
  }

  if (isComplete && warningCount > 0) {
    description += ` 배치 경고 ${warningCount}개는 따로 확인해 주세요.`;
  }

  find("#mission-description").textContent = description;
}

function createCreditBar(current, planned) {
  const plannedCredits = getPlannedAmount(current, planned);
  const widths = getBarWidths(current.current, plannedCredits, current.required);

  const done = create("span", { className: "done" });
  const expected = create("span", { className: "planned" });
  done.style.width = `${widths.done}%`;
  expected.style.width = `${widths.planned}%`;

  return create(
    "div",
    {},
    create(
      "p",
      {},
      create("strong", {}, current.label),
      ` 이수 ${current.current} + 예정 ${plannedCredits} / ${current.required}학점`,
    ),
    create(
      "div",
      { className: "stacked-bar", ariaHidden: "true", dataset: { credit: current.id } },
      done,
      expected,
    ),
  );
}

function renderCompletedCourses(totalCredits) {
  const names = new Set(state.completed.filter(isPassed).map((course) => course.name));

  find("#mission-completed summary").textContent = names.size > 0
    ? `실제 이수 과목 ${names.size}개, ${totalCredits}학점에서 시작`
    : "등록한 이수 과목이 없습니다";

  find("#mission-completed ul").replaceChildren(
    ...[...names].map((name) => create("li", {}, name)),
  );
}

function createMission(item, currentItem, onChange) {
  const plannedAmount = getPlannedAmount(currentItem, item);
  const plannedText = plannedAmount > 0 ? ` (예정 ${plannedAmount})` : "";

  const details = create(
    "details",
    { className: "mission-item", open: opened.has(item.id) },
    create(
      "summary",
      {},
      create("span", {}, item.name),
      create("small", {}, `${item.current} / ${item.required}${item.unit}${plannedText}`),
    ),
    item.note ? create("p", {}, item.note) : null,
    createCourseButtons(item, onChange),
  );

  details.addEventListener("toggle", () => {
    if (details.open) {
      opened.add(item.id);
    } else {
      opened.delete(item.id);
    }
  });

  return details;
}

function createCourseButtons(item, onChange) {
  const names = getCourseNames(item);
  const container = create("div", { className: "mission-courses" });

  if (item.options.length > 0) {
    container.append(
      create("p", {}, `아래 ${item.options.length}과목 중 ${item.required}${item.unit} 이수`),
    );
  }

  for (const name of names) {
    const button = create("button", { type: "button" }, name);
    button.addEventListener("click", () => pickCourse(name, item.id, onChange));
    container.append(button);
  }

  const customCategory = CUSTOM_CATEGORIES[item.id];

  if (customCategory) {
    const button = create("button", { type: "button" }, "과목 카드 만들기");
    button.addEventListener("click", () => startCustomCourse("", customCategory));
    container.append(button);
  }

  if (container.childElementCount === 0) {
    container.append(create("p", {}, "아래 과목 카드에서 골라 채우세요."));
  }

  return container;
}

function getCourseNames(item) {
  if (item.missing.length > 0) {
    return item.missing;
  }

  if (item.options.length > 0) {
    return item.options;
  }

  // 과목이 하나뿐인 요건은 요건 이름이 과목 이름과 같다.
  return catalog.courses.some((course) => course.name === item.name) ? [item.name] : [];
}

function getPlannedAmount(current, planned) {
  return roundCredits(planned.current - current.current);
}

/** 표준 학기가 다른 것은 참고 사항이라 경고로 세지 않는다. */
function countWarnings(issues) {
  return issues.filter((issue) => issue.kind !== "standard_semester").length;
}

function getRequirement(result, id) {
  return result.requirements.find((item) => item.id === id);
}
