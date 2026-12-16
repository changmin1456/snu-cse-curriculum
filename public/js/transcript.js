import { uploadFile } from "./api.js";
import { create, fillSelect, find } from "./dom.js";
import { catalog, state } from "./state.js";

export const CATEGORIES = [
  ["major", "컴공 전공"],
  ["other_major", "타 학과 전공 인정"],
  ["writing", "교양: 사고와 표현"],
  ["language", "교양: 외국어"],
  ["math", "교양: 수량적 분석과 추론"],
  ["science", "교양: 과학적 사고와 실험"],
  ["computer", "교양: 컴퓨터와 정보 활용"],
  ["world:언어와 문학", "학문의 세계: 언어와 문학"],
  ["world:문화와 예술", "학문의 세계: 문화와 예술"],
  ["world:역사와 철학", "학문의 세계: 역사와 철학"],
  ["world:정치와 경제", "학문의 세계: 정치와 경제"],
  ["world:인간과 사회", "학문의 세계: 인간과 사회"],
  ["world:생명과 환경", "학문의 세계: 생명과 환경"],
  ["general", "교양: 그 밖의 교양"],
  ["free", "자유선택·기타"],
];

const GRADES = [
  ["", "미입력"],
  ...["A+", "A0", "A-", "B+", "B0", "B-", "C+", "C0", "C-", "D+", "D0", "D-", "F", "S", "U"].map(
    (grade) => [grade, grade],
  ),
];

export function setupTranscript(onChange) {
  fillSelect(find("#new-category"), CATEGORIES, "major");
  fillSelect(find("#new-grade"), GRADES);

  find("#course-names").replaceChildren(
    ...catalog.courses.map((course) => create("option", { value: course.name })),
  );

  setupActions();
  setupUpload(onChange);
  setupAddForm(onChange);
  setupClear(onChange);
}

function setupActions() {
  for (const button of document.querySelectorAll('[data-action="upload"]')) {
    button.addEventListener("click", () => find("#transcript-file").click());
  }

  for (const button of document.querySelectorAll('[data-action="add"]')) {
    button.addEventListener("click", () => toggleAddForm(find("#add-course").hidden));
  }

  toggleAddForm(false);
}

function toggleAddForm(isOpen) {
  find("#add-course").hidden = !isOpen;

  for (const button of document.querySelectorAll('[data-action="add"]')) {
    button.setAttribute("aria-expanded", isOpen);
    button.textContent = isOpen ? "입력 닫기" : "직접 추가";
  }

  if (isOpen) {
    find("#new-name").focus();
  }
}

function setupClear(onChange) {
  const dialog = find("#clear-dialog");

  find("#clear-all").addEventListener("click", () => {
    dialog.returnValue = "";
    dialog.showModal();
  });

  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "delete") {
      state.completed = [];
      find("#upload-status").textContent = "";
      onChange();
    }
  });
}

function setupUpload(onChange) {
  const list = find("#course-list");
  const input = find("#transcript-file");

  input.addEventListener("change", () => {
    upload(input.files[0], onChange);
    input.value = "";
  });

  for (const type of ["dragover", "dragleave", "drop"]) {
    list.addEventListener(type, (event) => {
      event.preventDefault();
      list.classList.toggle("is-over", type === "dragover");
    });
  }

  list.addEventListener("drop", (event) => upload(event.dataTransfer.files[0], onChange));
}

async function upload(file, onChange) {
  if (!file) {
    return;
  }

  const status = find("#upload-status");
  status.textContent = "성적표를 읽는 중입니다.";

  try {
    const transcript = await uploadFile("/api/transcript", file);
    const isReplacing = state.completed.length > 0;

    if (isReplacing && !confirm("지금 입력된 이수 과목을 성적표 내용으로 바꿀까요?")) {
      status.textContent = "성적표를 적용하지 않았습니다.";
      return;
    }

    state.completed = transcript.courses;
    status.textContent = `${transcript.courses.length}과목을 읽었습니다. ${transcript.warnings.join(" ")}`;
    onChange();
  } catch (error) {
    status.textContent = error.message;
  }
}

function setupAddForm(onChange) {
  const name = find("#new-name");

  name.addEventListener("input", () => {
    const course = findByName(name.value);

    if (course) {
      find("#new-credits").value = course.credits;
      find("#new-category").value = "major";
    }
  });

  find("#add-course").addEventListener("submit", (event) => {
    event.preventDefault();

    const course = findByName(name.value);

    state.completed.push({
      code: course?.code ?? null,
      name: course?.name ?? name.value.trim(),
      credits: Number(find("#new-credits").value),
      category: find("#new-category").value,
      grade: find("#new-grade").value || null,
      is_foreign_lecture: false,
    });

    name.value = "";
    name.focus();
    onChange();
  });
}

function findByName(name) {
  const simplify = (text) => text.replaceAll(" ", "");

  return catalog.courses.find((course) => simplify(course.name) === simplify(name));
}

export function renderTranscript(onChange) {
  const hasCourses = state.completed.length > 0;

  find("#empty-guide").hidden = hasCourses;
  find("#course-table").hidden = !hasCourses;
  find("#register-actions").hidden = !hasCourses;
  find("#list-footer").hidden = !hasCourses;
  find("#course-count").textContent = `${state.completed.length}과목`;

  find("#completed-rows").replaceChildren(
    ...state.completed.map((course, index) => createRow(course, index, onChange)),
  );
}

function createRow(course, index, onChange) {
  const category = create("select", { ariaLabel: `${course.name} 이수 구분` });
  fillSelect(category, CATEGORIES, course.category);
  category.addEventListener("change", () => {
    course.category = category.value;
    onChange();
  });

  const grade = create("select", { ariaLabel: `${course.name} 성적` });
  fillSelect(grade, GRADES, course.grade ?? "");
  grade.addEventListener("change", () => {
    course.grade = grade.value || null;
    onChange();
  });

  const foreign = create("input", {
    type: "checkbox",
    checked: course.is_foreign_lecture,
    ariaLabel: `${course.name} 외국어 강의`,
  });
  foreign.addEventListener("change", () => {
    course.is_foreign_lecture = foreign.checked;
    onChange();
  });

  const remove = create("button", { type: "button", ariaLabel: `${course.name} 삭제` }, "삭제");
  remove.addEventListener("click", () => {
    state.completed.splice(index, 1);
    onChange();
  });

  const details = [course.code, course.semester].filter(Boolean).join(" · ");

  return create(
    "tr",
    {},
    create("td", {}, course.name, create("small", {}, details)),
    create("td", {}, String(course.credits)),
    create("td", {}, category),
    create("td", {}, grade),
    create("td", {}, foreign),
    create("td", {}, remove),
  );
}
