import { getCreditItems, roundCredits } from "./credits.js";
import { create, find } from "./dom.js";
import { catalog, plannedCodes, state } from "./state.js";

const SUMMARY_ITEMS = [
  ["total", "총 이수학점"],
  ["major", "전공학점"],
  ["general", "교양학점"],
];

const GPA_ITEMS = [
  ["total_gpa", "전체 평점"],
  ["major_gpa", "전공 평점"],
];

const DETAIL_GROUPS = ["전공", "교양", "기타 졸업 요건"];

const STATUS_LABELS = { met: "충족", unmet: "미충족", check: "확인 필요" };

// 사용자가 직접 확인해서 체크하는 요건
const MANUAL_CHECKS = {
  life_respect: ["lifeRespectDone", "이수했어요"],
  thesis: ["thesisDone", "통과했어요"],
};

const MAX_VISIBLE_OPTIONS = 3;

// 다시 그려도 펼친 목록과 필터가 유지되도록 화면별로 기억한다.
const views = {
  graduation: { opened: new Set(["전공"]), unmetOnly: false },
  simulation: { opened: new Set(), unmetOnly: false },
};

export function setupGraduation() {
  find("#notices").replaceChildren(
    ...catalog.requirements.notices.map((notice) => create("li", {}, notice)),
  );

  const links = catalog.requirements.sources.flatMap((source) => [
    create("a", { href: source.url, target: "_blank", rel: "noopener" }, source.name),
    "  ",
  ]);

  find("#sources").replaceChildren(`출처 (${catalog.requirements.checked_at} 확인): `, ...links);
}

/** 과목이 있을 때만 화면 위쪽에 주요 학점을 보여 준다. 졸업 요건과 수강 설계 탭에는 같은 내용이 있어 숨긴다. */
export function renderOverview(result) {
  find("#overview").hidden = state.completed.length === 0;

  find("#overview").replaceChildren(
    ...getCreditItems(result).map((item) =>
      create(
        "div",
        {},
        create("dt", {}, item.label),
        create("dd", {}, create("strong", {}, String(item.current)), ` / ${item.required}`),
        createProgress(item, item.label),
      ),
    ),
  );
}

export function renderGraduation(result, onChange) {
  const hasCourses = state.completed.length > 0;

  renderResult(find("#graduation-result"), views.graduation, result, {
    hasCourses,
    guide: hasCourses ? null : createRegisterGuide(),
    verdict: result.can_graduate ? "졸업 요건을 모두 충족했습니다." : "",
    warnings: result.warnings,
    onCheck: (key, isChecked) => {
      state[key] = isChecked;
      onChange();
    },
  });
}

export function renderSimulation(result) {
  const hasCourses = state.completed.length + plannedCodes().size > 0;

  renderResult(find("#simulation-result"), views.simulation, result, {
    hasCourses,
    guide: hasCourses ? null : createGuide("과목을 학기에 넣으면 결과를 확인할 수 있어요."),
    verdict: "",
    warnings: result.warnings,
    hidesSummary: true,
  });
}

function renderResult(container, view, result, options) {
  const focusKey = container.contains(document.activeElement)
    ? document.activeElement.dataset.focus
    : null;

  const draw = () => renderResult(container, view, result, options);
  const { hasCourses, guide, verdict, warnings, hidesSummary } = options;

  const children = [
    hasCourses && verdict
      ? create("p", { className: `verdict ${result.can_graduate ? "is-met" : ""}` }, verdict)
      : null,
    hidesSummary
      ? null
      : create(
          "div",
          { className: "summary-cards" },
          ...SUMMARY_ITEMS.map(([id, label]) =>
            createSummaryCard(getRequirement(result, id), label, hasCourses),
          ),
        ),
    hasCourses ? createGpaRow(result) : null,
    guide,
    createWarnings(warnings),
    createDetails(view, result, options, draw),
  ];

  container.replaceChildren(...children.filter(Boolean));

  if (focusKey) {
    container.querySelector(`[data-focus="${focusKey}"]`)?.focus();
  }
}

function createSummaryCard(item, label, hasCourses) {
  const remaining = roundCredits(item.required - item.current);

  return create(
    "div",
    { className: "summary-card card" },
    create("h3", {}, label),
    create(
      "p",
      { className: "amount" },
      create("strong", {}, String(item.current)),
      ` / ${item.required}학점 이수`,
    ),
    createProgress(item, label),
    hasCourses
      ? create(
          "p",
          { className: "remaining" },
          item.is_met ? createBadge("met") : `${remaining}학점 남음`,
        )
      : null,
  );
}

function createGpaRow(result) {
  return create(
    "dl",
    { className: "gpa-row" },
    ...GPA_ITEMS.map(([id, label]) => {
      const item = getRequirement(result, id);
      const hasGrade = item.current !== null;

      return create(
        "div",
        {},
        create("dt", {}, label),
        create(
          "dd",
          {},
          hasGrade ? create("strong", {}, item.current.toFixed(2)) : "성적 미입력",
          hasGrade ? ` (기준 ${item.required.toFixed(1)} 이상)` : null,
        ),
        createBadge(item.status),
      );
    }),
  );
}

function createRegisterGuide() {
  const button = create("button", { type: "button", className: "primary" }, "이수 과목 등록");

  button.addEventListener("click", () => {
    find("#tab-transcript").click();
    find("#tab-transcript").focus();
  });

  return createGuide("이수 과목을 등록하면 학점과 평점을 확인할 수 있어요.", button);
}

function createGuide(message, button = null) {
  return create("div", { className: "guide" }, create("p", {}, message), button);
}

function createWarnings(warnings) {
  if (warnings.length === 0) {
    return null;
  }

  const items = [...new Set(warnings)].map((warning) => create("li", {}, warning));

  return create("ul", { className: "warnings" }, ...items);
}

function createDetails(view, result, options, draw) {
  const summaryIds = [...SUMMARY_ITEMS, ...GPA_ITEMS].map(([id]) => id);
  const items = result.requirements.filter((item) => !summaryIds.includes(item.id));
  const visibleItems = view.unmetOnly ? items.filter((item) => !item.is_met) : items;

  const groups = DETAIL_GROUPS.map((group) => {
    const groupItems = visibleItems.filter((item) => item.group === group);

    return groupItems.length > 0 ? createGroup(view, group, groupItems, items, options) : null;
  }).filter(Boolean);

  return create(
    "section",
    { className: "details card" },
    create(
      "div",
      { className: "details-head" },
      create("h3", {}, "세부 요건"),
      createFilter(view, draw),
    ),
    ...(groups.length > 0
      ? groups
      : [create("p", { className: "empty" }, "미충족 요건이 없습니다.")]),
  );
}

function createFilter(view, draw) {
  const buttons = [
    ["전체", false],
    ["미충족만", true],
  ].map(([label, unmetOnly]) => {
    const button = create(
      "button",
      {
        type: "button",
        ariaPressed: String(view.unmetOnly === unmetOnly),
        dataset: { focus: `filter-${unmetOnly}` },
      },
      label,
    );

    button.addEventListener("click", () => {
      view.unmetOnly = unmetOnly;
      draw();
    });

    return button;
  });

  return create("div", { className: "filter", role: "group", ariaLabel: "요건 거르기" }, ...buttons);
}

function createGroup(view, group, groupItems, allItems, options) {
  const total = allItems.filter((item) => item.group === group);
  const metCount = total.filter((item) => item.is_met).length;

  const summary = create(
    "summary",
    { dataset: { focus: `group-${group}` } },
    create("span", {}, group),
    options.hasCourses
      ? create("small", {}, `${total.length}개 중 ${metCount}개 충족`)
      : null,
  );

  return createDisclosure(
    view,
    group,
    "group",
    summary,
    ...groupItems.map((item) => createRequirement(view, item, options)),
  );
}

function createRequirement(view, item, options) {
  return create(
    "div",
    { className: "requirement" },
    create(
      "div",
      { className: "requirement-head" },
      create("span", { className: "requirement-name" }, item.name),
      item.required !== null
        ? create("span", { className: "requirement-amount" }, getAmount(item))
        : null,
      options.hasCourses || item.is_met ? createBadge(item.status) : null,
    ),
    item.note ? create("p", {}, item.note) : null,
    createManualCheck(item, options),
    createMissingCourses(view, item),
    createOptions(view, item),
  );
}

function getAmount(item) {
  return `${item.current} / ${item.required}${item.unit} 이수`;
}

function createManualCheck(item, { onCheck }) {
  const manualCheck = MANUAL_CHECKS[item.id];

  if (!manualCheck || !onCheck) {
    return null;
  }

  const [key, label] = manualCheck;
  const input = create("input", {
    type: "checkbox",
    checked: state[key],
    ariaLabel: `${item.name} ${label}`,
    dataset: { focus: `check-${item.id}` },
  });

  input.addEventListener("change", () => onCheck(key, input.checked));

  return create("label", { className: "manual-check" }, input, ` ${label}`);
}

function createMissingCourses(view, item) {
  if (item.missing.length === 0) {
    return null;
  }

  return createCourseDisclosure(view, item, `남은 과목 ${item.missing.length}개`, item.missing);
}

/** 여러 과목 중 골라 듣는 요건은 몇 개를 들어야 하는지 먼저 알려 준다. */
function createOptions(view, item) {
  if (item.options.length === 0 || item.is_met) {
    return null;
  }

  const rule = `아래 ${item.options.length}과목 중 ${item.required}${item.unit} 이수`;

  const courses = item.options.length <= MAX_VISIBLE_OPTIONS
    ? createCourseList(item.options)
    : createCourseDisclosure(view, item, "선택할 수 있는 과목 보기", item.options);

  return create("div", {}, create("p", { className: "option-rule" }, rule), courses);
}

function createCourseDisclosure(view, item, label, courses) {
  const summary = create("summary", { dataset: { focus: `courses-${item.id}` } }, label);

  return createDisclosure(view, item.id, "course-disclosure", summary, createCourseList(courses));
}

function createCourseList(courses) {
  return create(
    "ul",
    { className: "course-names" },
    ...courses.map((course) => create("li", {}, course)),
  );
}

function createDisclosure(view, key, className, summary, ...children) {
  const details = create("details", { className, open: view.opened.has(key) }, summary, ...children);

  details.addEventListener("toggle", () => {
    if (details.open) {
      view.opened.add(key);
    } else {
      view.opened.delete(key);
    }
  });

  return details;
}

function createBadge(status) {
  return create("span", { className: `badge ${status}` }, STATUS_LABELS[status]);
}

function createProgress(item, label) {
  return create("progress", {
    max: item.required,
    value: item.current,
    ariaLabel: label,
    dataset: { credit: item.id },
  });
}

function getRequirement(result, id) {
  return result.requirements.find((item) => item.id === id);
}
