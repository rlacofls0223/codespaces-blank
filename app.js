const STORAGE_KEY = "wrong-note-app-v1";
const INITIAL_NOTES = [
  {
    id: "sample-1",
    subject: "한국사",
    question: "조선 세종 때 설치되어 천문 관측과 역법 연구를 담당한 기관은?",
    answer: "관상감입니다. 관상감은 천문, 지리, 역법을 맡아보던 관서로, 세종 때 과학 기술 발전과 함께 역할이 확대되었습니다.",
    memo: "집현전은 학문 연구 기관, 관상감은 천문·역법 담당!",
    createdAt: "2026-12-18T09:00:00.000Z",
    dueAt: "2026-12-21T00:00:00.000Z",
    interval: 0,
    mastered: false,
  },
  {
    id: "sample-2",
    subject: "영어",
    question: "다음 문장에서 어법상 틀린 부분을 고르세요: She suggested me to take a short break.",
    answer: "suggest는 목적어 + to부정사 형태로 쓰지 않습니다. 'She suggested that I take a short break.' 또는 'She suggested taking a short break.'로 고칩니다.",
    memo: "suggest / recommend 뒤에는 동명사 또는 that절!",
    createdAt: "2026-12-17T09:00:00.000Z",
    dueAt: "2026-12-21T00:00:00.000Z",
    interval: 0,
    mastered: false,
  },
  {
    id: "sample-3",
    subject: "컴퓨터활용능력",
    question: "엑셀에서 절대 참조 셀 주소를 입력할 때 사용하는 기호는?",
    answer: "달러 기호($)를 사용합니다. 예를 들어 $A$1은 열과 행 모두 고정, A$1은 행만 고정, $A1은 열만 고정합니다.",
    memo: "F4 키를 눌러 상대/절대 참조를 전환할 수 있음",
    createdAt: "2026-12-15T09:00:00.000Z",
    dueAt: "2026-12-21T00:00:00.000Z",
    interval: 1,
    mastered: true,
  },
];

const $ = (selector) => document.querySelector(selector);
const notesList = $("#notesList");
const noteDialog = $("#noteDialog");
const noteForm = $("#noteForm");
let notes = loadNotes();
let activeView = "notes";
let activeSubject = "";
let activeFilter = "all";
let reviewQueue = [];
let reviewIndex = 0;
let toastTimer;

function loadNotes() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return INITIAL_NOTES;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("저장된 오답 데이터 형식이 올바르지 않습니다.");
    return parsed;
  } catch (error) {
    console.error("오답노트를 불러오지 못했습니다.", error);
    return INITIAL_NOTES;
  }
}

function saveNotes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch (error) {
    console.error("오답노트를 저장하지 못했습니다.", error);
    showToast("저장 공간이 부족해요. 브라우저 저장 공간을 확인해주세요.");
  }
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function isDue(note) {
  return new Date(note.dueAt) <= startOfToday();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function formatDate(value) {
  const date = new Date(value);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}

function relativeDue(note) {
  if (isDue(note)) return "오늘 복습";
  if (note.mastered) return "복습 완료";
  const due = new Date(note.dueAt);
  return `${due.getMonth() + 1}/${due.getDate()} 복습 예정`;
}

function render() {
  renderSubjects();
  renderNotes();
  renderStats();
  $("#navDueCount").textContent = String(notes.filter(isDue).length);
  $("#todayLabel").textContent = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(new Date());
  $("#breadcrumbCurrent").textContent = activeView === "review" ? "오늘의 복습" : activeSubject || "전체 오답";
}

function renderStats() {
  const due = notes.filter(isDue).length;
  $("#totalCount").textContent = String(notes.length);
  $("#dueCount").textContent = String(due);
  $("#masteredCount").textContent = String(notes.filter((note) => note.mastered).length);
  $("#dueFoot").textContent = due ? "복습할 오답이 있어요" : "오늘 복습은 모두 끝났어요";
  $("#allTabCount").textContent = String(notes.length);
  $("#dueTabCount").textContent = String(due);
}

function renderSubjects() {
  const subjects = [...new Set(notes.map((note) => note.subject))].sort((a, b) => a.localeCompare(b, "ko"));
  $("#subjectList").innerHTML = subjects.map((subject, index) => {
    const count = notes.filter((note) => note.subject === subject).length;
    return `<button class="subject-item ${activeSubject === subject ? "selected" : ""}" data-subject="${escapeHtml(subject)}"><span class="subject-color" style="background:${["#a89af7", "#70c6a7", "#f0a775", "#e58eb2", "#76aed9"][index % 5]}"></span>${escapeHtml(subject)}<span class="subject-count">${count}</span></button>`;
  }).join("");
  $("#subjectOptions").innerHTML = subjects.map((subject) => `<option value="${escapeHtml(subject)}"></option>`).join("");
}

function filteredNotes() {
  const query = $("#searchInput").value.trim().toLocaleLowerCase();
  return notes.filter((note) => {
    if (activeSubject && note.subject !== activeSubject) return false;
    if (activeFilter === "due" && !isDue(note)) return false;
    if (activeFilter === "mastered" && !note.mastered) return false;
    if (!query) return true;
    return [note.subject, note.question, note.answer, note.memo].some((value) => value.toLocaleLowerCase().includes(query));
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderNotes() {
  const shown = filteredNotes();
  notesList.innerHTML = shown.map((note) => `
    <article class="note-card">
      <div class="note-meta">
        <span class="subject-tag">${escapeHtml(note.subject)}</span>
        <span class="note-date">${formatDate(note.createdAt)}</span>
        <span class="note-status ${note.mastered ? "mastered" : ""}">${relativeDue(note)}</span>
      </div>
      <div class="note-question"><span class="q-mark">Q.</span><span>${escapeHtml(note.question)}</span></div>
      <div class="note-answer"><span class="a-mark">A.</span><span>${escapeHtml(note.answer)}</span></div>
      ${note.memo ? `<div class="note-memo"><strong>✳ 나의 메모</strong>${escapeHtml(note.memo)}</div>` : ""}
      <div class="note-footer">
        <span class="note-repeat">복습 간격 ${note.interval || 0}일</span>
        <div class="note-actions">
          <button class="text-action" data-action="edit" data-id="${escapeHtml(note.id)}">수정</button>
          <button class="text-action delete" data-action="delete" data-id="${escapeHtml(note.id)}">삭제</button>
        </div>
      </div>
    </article>`).join("");
  const empty = shown.length === 0;
  $("#emptyState").classList.toggle("hidden", !empty);
  notesList.classList.toggle("hidden", empty);
  $("#emptyTitle").textContent = notes.length === 0 ? "아직 기록된 오답이 없어요" : "조건에 맞는 오답이 없어요";
  $("#emptyMessage").textContent = notes.length === 0 ? "첫 번째 오답을 기록하고 나만의 노트를 만들어보세요." : "검색어나 과목 필터를 바꿔서 다시 찾아보세요.";
  $("#emptyAddButton").classList.toggle("hidden", notes.length > 0);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function openDialog(note) {
  noteForm.reset();
  $("#noteId").value = note?.id || "";
  $("#dialogTitle").textContent = note ? "오답 수정하기" : "새 오답 기록하기";
  if (note) {
    $("#subjectInput").value = note.subject;
    $("#questionInput").value = note.question;
    $("#answerInput").value = note.answer;
    $("#memoInput").value = note.memo || "";
  } else if (activeSubject) {
    $("#subjectInput").value = activeSubject;
  }
  noteDialog.showModal();
  $("#subjectInput").focus();
}

function setView(view) {
  activeView = view;
  $("#notesView").classList.toggle("hidden", view !== "notes");
  $("#reviewView").classList.toggle("hidden", view !== "review");
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  if (view === "review") startReview();
  render();
}

function startReview() {
  reviewQueue = notes.filter(isDue).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  reviewIndex = 0;
  renderReview();
}

function renderReview() {
  const total = reviewQueue.length;
  const finished = Math.min(reviewIndex, total);
  $("#reviewProgressText").textContent = `${finished} / ${total}`;
  $("#reviewProgressBar").style.width = `${total ? (finished / total) * 100 : 0}%`;
  const container = $("#reviewContainer");
  if (reviewIndex >= total) {
    container.innerHTML = `<div class="review-empty"><div class="checkmark">✓</div><h2>${total === 0 ? "오늘 복습할 오답이 없어요!" : "오늘 복습을 모두 마쳤어요!"}</h2><p>${total === 0 ? "새 오답을 기록하거나, 전체 노트에서 복습할 문제를 확인해보세요." : "잘했어요. 꾸준히 쌓은 기억이 실력이 되고 있어요."}</p><button class="button button-outline" id="backToNotes">내 오답노트 보기 <span>→</span></button></div>`;
    $("#backToNotes").addEventListener("click", () => setView("notes"));
    return;
  }
  const note = reviewQueue[reviewIndex];
  container.innerHTML = `
    <article class="review-card">
      <div class="note-meta"><span class="subject-tag">${escapeHtml(note.subject)}</span><span class="note-date">기록 ${formatDate(note.createdAt)}</span></div>
      <div class="review-card-content">
        <p class="review-prompt">정답을 떠올려 보세요</p>
        <div class="note-question"><span class="q-mark">Q.</span><span>${escapeHtml(note.question)}</span></div>
        <div class="review-answer hidden" id="reviewAnswer"><strong>정답</strong><br />${escapeHtml(note.answer)}${note.memo ? `<div class="review-memo"><strong>✳ 나의 메모</strong><br />${escapeHtml(note.memo)}</div>` : ""}</div>
      </div>
      <div class="review-buttons" id="reviewButtons"><button class="button button-outline" id="showAnswer">정답 확인하기 <span>↓</span></button></div>
    </article>`;
  $("#showAnswer").addEventListener("click", () => {
    $("#reviewAnswer").classList.remove("hidden");
    $(".review-prompt").textContent = "정답을 확인하고 기억을 점검해요";
    $("#reviewButtons").innerHTML = `<button class="button button-outline" id="againButton">↻ 다시 복습</button><button class="button button-primary" id="rememberButton">기억했어요 <span>→</span></button>`;
    $("#againButton").addEventListener("click", () => finishReview(false));
    $("#rememberButton").addEventListener("click", () => finishReview(true));
  });
}

function finishReview(remembered) {
  const note = reviewQueue[reviewIndex];
  if (remembered) {
    const intervals = [1, 3, 7, 14, 30];
    note.interval = intervals[Math.min(note.interval || 0, intervals.length - 1)];
    note.dueAt = new Date(Date.now() + note.interval * 86400000).toISOString();
    note.mastered = note.interval >= 7;
    showToast(note.mastered ? "잘했어요! 복습 완료로 기록했어요." : `${note.interval}일 뒤에 다시 복습해요.`);
  } else {
    note.interval = 0;
    note.dueAt = startOfToday().toISOString();
    note.mastered = false;
    showToast("이 문제는 오늘 다시 복습할 수 있어요.");
  }
  saveNotes();
  reviewIndex += 1;
  renderReview();
  render();
}

document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", () => setView(item.dataset.view)));
["topAddButton", "heroAddButton", "sectionAddButton", "emptyAddButton"].forEach((id) => $(`#${id}`).addEventListener("click", () => openDialog()));
$("#addSubjectButton").addEventListener("click", () => openDialog());
$("#tipReviewButton").addEventListener("click", () => setView("review"));
$("#closeDialog").addEventListener("click", () => noteDialog.close());
$("#cancelDialog").addEventListener("click", () => noteDialog.close());
$("#searchInput").addEventListener("input", renderNotes);
document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
  activeFilter = tab.dataset.filter;
  document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("active", item === tab));
  renderNotes();
}));

$("#subjectList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-subject]");
  if (!button) return;
  activeSubject = activeSubject === button.dataset.subject ? "" : button.dataset.subject;
  $("#notesHeading").textContent = activeSubject ? `${activeSubject} 오답노트` : "내 오답노트";
  $("#notesDescription").textContent = activeSubject ? `${activeSubject} 과목의 오답을 모아보고 복습해요.` : "틀린 문제를 모아보고 다시 복습해요.";
  render();
});

notesList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const note = notes.find((item) => item.id === button.dataset.id);
  if (!note) return;
  if (button.dataset.action === "edit") openDialog(note);
  if (button.dataset.action === "delete" && window.confirm("이 오답을 삭제할까요?")) {
    notes = notes.filter((item) => item.id !== note.id);
    saveNotes();
    render();
    showToast("오답을 삭제했어요.");
  }
});

noteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!noteForm.reportValidity()) return;
  const id = $("#noteId").value;
  const existing = notes.find((note) => note.id === id);
  const updated = {
    id: id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
    subject: $("#subjectInput").value.trim(),
    question: $("#questionInput").value.trim(),
    answer: $("#answerInput").value.trim(),
    memo: $("#memoInput").value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString(),
    dueAt: existing?.dueAt || startOfToday().toISOString(),
    interval: existing?.interval || 0,
    mastered: existing?.mastered || false,
  };
  if (existing) notes = notes.map((note) => note.id === id ? updated : note);
  else notes.unshift(updated);
  saveNotes();
  noteDialog.close();
  activeSubject = "";
  render();
  showToast(existing ? "오답을 수정했어요." : "오답을 기록했어요. 오늘 복습 목록에 추가됐어요.");
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    setView("notes");
    $("#searchInput").focus();
  }
  if (event.key === "Escape" && noteDialog.open) noteDialog.close();
});

render();
