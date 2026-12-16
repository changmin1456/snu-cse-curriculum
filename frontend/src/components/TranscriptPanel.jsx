import { useEffect, useRef, useState } from "react";

import { uploadFile } from "../lib/api.js";
import { CATEGORIES, GRADES } from "../lib/options.js";
import { Dialog } from "./Dialog.jsx";
import { Select } from "./Select.jsx";
import { TabPanel } from "./Tabs.jsx";

// Vercel이 4.5MB보다 큰 요청을 받지 않아 미리 막는다.
const MAX_FILE_SIZE = 4 * 1024 * 1024;

const EMPTY_FORM = { name: "", credits: "3", category: "major", grade: "" };

export function TranscriptPanel({ isOpen, isLoggedIn, catalog, record, updateRecord }) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [uploadedCourses, setUploadedCourses] = useState(null);
  const [status, setStatus] = useState("");
  const fileInput = useRef(null);

  const { completed } = record;
  const hasCourses = completed.length > 0;

  const upload = async (file) => {
    if (!file) {
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setStatus("파일은 4MB까지만 올릴 수 있습니다.");
      return;
    }

    setStatus("성적표를 읽는 중입니다.");

    try {
      const transcript = await uploadFile("/api/transcript", file);

      if (hasCourses) {
        setStatus("");
        setUploadedCourses(transcript);
      } else {
        applyTranscript(transcript);
      }
    } catch (error) {
      setStatus(error.message);
    }
  };

  const applyTranscript = (transcript) => {
    updateRecord({ completed: transcript.courses });
    setStatus(`${transcript.courses.length}과목을 읽었습니다. ${transcript.warnings.join(" ")}`);
    setUploadedCourses(null);
  };

  const changeCourse = (index, changes) => {
    updateRecord({
      completed: completed.map((course, position) =>
        position === index ? { ...course, ...changes } : course,
      ),
    });
  };

  const removeCourse = (index) => {
    updateRecord({ completed: completed.filter((_, position) => position !== index) });
  };

  const clearCourses = () => {
    updateRecord({ completed: [] });
    setStatus("");
    setIsClearing(false);
  };

  const handleDrag = (event) => {
    event.preventDefault();
    setIsDraggingOver(event.type === "dragover");
  };

  const handleDrop = (event) => {
    handleDrag(event);
    upload(event.dataTransfer.files[0]);
  };

  const uploadButton = (className) => (
    <button type="button" className={className} data-action="upload" onClick={() => fileInput.current.click()}>
      성적표 올리기
    </button>
  );

  const addButton = (className) => (
    <button
      type="button"
      className={className}
      data-action="add"
      aria-controls="add-course"
      aria-expanded={isFormOpen}
      onClick={() => setIsFormOpen(!isFormOpen)}
    >
      {isFormOpen ? "입력 닫기" : "직접 추가"}
    </button>
  );

  return (
    <TabPanel name="transcript" isOpen={isOpen}>
      <div className="section-title with-actions">
        <div>
          <h2>이수 과목</h2>
          <p>{isLoggedIn ? "입력한 내용은 내 계정에 저장됩니다." : "입력한 내용은 이 브라우저에만 저장됩니다."}</p>
        </div>

        {hasCourses && (
          <div id="register-actions" className="actions">
            {uploadButton()}
            {addButton("primary")}
          </div>
        )}
      </div>

      <input
        ref={fileInput}
        id="transcript-file"
        type="file"
        accept="application/pdf,.pdf"
        aria-label="성적표 PDF"
        hidden
        onChange={(event) => {
          upload(event.target.files[0]);
          event.target.value = "";
        }}
      />
      <p id="upload-status" className="upload-status" role="status">{status}</p>

      {isFormOpen && (
        <CourseForm
          catalog={catalog}
          onAdd={(course) => updateRecord({ completed: [...completed, course] })}
        />
      )}

      <div
        id="course-list"
        className={`course-list card ${isDraggingOver ? "is-over" : ""}`}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
      >
        {hasCourses ? (
          <CourseTable courses={completed} onChange={changeCourse} onRemove={removeCourse} />
        ) : (
          <div id="empty-guide" className="empty-guide">
            <h3>이수한 과목을 등록해 주세요</h3>
            <p>등록하면 남은 졸업 요건을 바로 계산합니다.<br />성적표 PDF를 여기로 끌어다 놓아도 됩니다.</p>

            <div className="actions">
              {uploadButton("primary")}
              {addButton()}
            </div>

            <small>PDF, 4MB 이하. 파일은 서버에 저장하지 않습니다.</small>
          </div>
        )}
      </div>

      {hasCourses && (
        <div id="list-footer" className="list-footer">
          <span id="course-count">{completed.length}과목</span>
          <button id="clear-all" className="text-button" type="button" onClick={() => setIsClearing(true)}>
            모두 지우기
          </button>
        </div>
      )}

      {isClearing && (
        <Dialog title="이수 과목을 모두 지울까요?" onClose={() => setIsClearing(false)}>
          <p>지운 과목은 되돌릴 수 없습니다. 수강 계획은 그대로 남습니다.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setIsClearing(false)}>취소</button>
            <button type="button" className="danger" onClick={clearCourses}>모두 지우기</button>
          </div>
        </Dialog>
      )}

      {uploadedCourses && (
        <Dialog title="성적표 내용으로 바꿀까요?" onClose={() => setUploadedCourses(null)}>
          <p>지금 입력된 이수 과목 {completed.length}개가 성적표의 {uploadedCourses.courses.length}과목으로 바뀝니다.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setUploadedCourses(null)}>취소</button>
            <button type="button" className="primary" onClick={() => applyTranscript(uploadedCourses)}>바꾸기</button>
          </div>
        </Dialog>
      )}
    </TabPanel>
  );
}

function CourseForm({ catalog, onAdd }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const nameInput = useRef(null);

  useEffect(() => nameInput.current.focus(), []);

  const change = (changes) => setForm((current) => ({ ...current, ...changes }));

  // 학과 과목 이름을 고르면 학점과 이수 구분을 맞춰 준다.
  const changeName = (name) => {
    const course = findByName(catalog, name);

    change(course ? { name, credits: String(course.credits), category: "major" } : { name });
  };

  const submit = (event) => {
    event.preventDefault();

    const course = findByName(catalog, form.name);

    onAdd({
      code: course?.code ?? null,
      name: course?.name ?? form.name.trim(),
      credits: Number(form.credits),
      category: form.category,
      grade: form.grade || null,
      is_foreign_lecture: false,
    });

    change({ name: "" });
    nameInput.current.focus();
  };

  return (
    <form id="add-course" className="add-course card" onSubmit={submit}>
      <label className="field-name">
        과목명
        <input
          ref={nameInput}
          id="new-name"
          list="course-names"
          required
          pattern=".*\S.*"
          maxLength="100"
          autoComplete="off"
          value={form.name}
          onChange={(event) => changeName(event.target.value)}
        />
      </label>
      <datalist id="course-names">
        {catalog.courses.map((course) => <option key={course.code} value={course.name} />)}
      </datalist>

      <label>
        학점
        <input
          id="new-credits"
          type="number"
          min="0"
          max="20"
          step="0.5"
          required
          value={form.credits}
          onChange={(event) => change({ credits: event.target.value })}
        />
      </label>

      <label>
        이수 구분
        <Select
          id="new-category"
          options={CATEGORIES}
          value={form.category}
          onChange={(event) => change({ category: event.target.value })}
        />
      </label>

      <label>
        성적
        <Select
          id="new-grade"
          options={GRADES}
          value={form.grade}
          onChange={(event) => change({ grade: event.target.value })}
        />
      </label>

      <button className="primary">추가</button>
    </form>
  );
}

function CourseTable({ courses, onChange, onRemove }) {
  return (
    <div id="course-table" className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>과목</th>
            <th>학점</th>
            <th>이수 구분</th>
            <th>성적</th>
            <th>외국어 강의</th>
            <th><span className="visually-hidden">삭제</span></th>
          </tr>
        </thead>
        <tbody id="completed-rows">
          {courses.map((course, index) => (
            // 같은 과목을 재수강하면 코드가 겹치므로 순서를 함께 쓴다.
            <tr key={`${index}-${course.code ?? course.name}`}>
              <td>
                {course.name}
                <small>{[course.code, course.semester].filter(Boolean).join(" · ")}</small>
              </td>
              <td>{course.credits}</td>
              <td>
                <Select
                  options={CATEGORIES}
                  aria-label={`${course.name} 이수 구분`}
                  value={course.category}
                  onChange={(event) => onChange(index, { category: event.target.value })}
                />
              </td>
              <td>
                <Select
                  options={GRADES}
                  aria-label={`${course.name} 성적`}
                  value={course.grade ?? ""}
                  onChange={(event) => onChange(index, { grade: event.target.value || null })}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  aria-label={`${course.name} 외국어 강의`}
                  checked={course.is_foreign_lecture}
                  onChange={(event) => onChange(index, { is_foreign_lecture: event.target.checked })}
                />
              </td>
              <td>
                <button type="button" aria-label={`${course.name} 삭제`} onClick={() => onRemove(index)}>삭제</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function findByName(catalog, name) {
  const simplify = (text) => text.replaceAll(" ", "");

  return catalog.courses.find((course) => simplify(course.name) === simplify(name));
}
