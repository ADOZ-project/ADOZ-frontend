// 회의록 목록·상세 공통 (Figma 11)
// 원문·올린 사람·발언자별 횟수는 이제 서버가 준다 (MeetingBrief.created_by_name, Meeting.raw_text·speakers)
// 아래 saveRaw·loadRaw·speakerCounts는 예전 방식(이 기기 저장)이라 더 쓰지 않는다
import { escapeHtml } from "./common.js";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

// "2026-12-14" → "2026.12.14 (월)"
export function fmtMeetingDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const w = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}.${String(m).padStart(2, "0")}.${String(d).padStart(2, "0")} (${w})`;
}

// "2026-12-18" → "12.18 (금)"
export function fmtDueShort(dateStr) {
  return fmtMeetingDate(dateStr).slice(5);
}

// ---------- 이 기기에 저장한 원문 ----------
const rawKey = (id) => `adoz_meeting_raw_${id}`;
export const saveRaw = (id, raw, userId) => localStorage.setItem(rawKey(id), JSON.stringify({ raw, by: userId }));
export function loadRaw(id) {
  try {
    return JSON.parse(localStorage.getItem(rawKey(id)) || "null");
  } catch {
    return null;
  }
}

// 원문 → [{name, count}] (한 줄에 "이름: 내용", 콜론 없는 줄은 앞 발언에 이어 붙음)
const LINE_RE = /^\s*\[?([^:：\]\n]{1,20}?)\]?\s*[:：]\s*(.*)$/;
export function speakerCounts(raw) {
  const counts = new Map();
  let last = null;
  for (const row of raw.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const m = row.match(LINE_RE);
    if (m && m[2].trim()) {
      last = m[1].trim().replace(/\s*(님|씨)$/, "");
      counts.set(last, (counts.get(last) || 0) + 1);
    }
  }
  return counts;
}

// 상태 알약
export const TASK_STATUS = {
  DRAFT: { label: "초안", cls: "st-draft" },
  TODO: { label: "할 일", cls: "st-todo" },
  DOING: { label: "진행 중", cls: "st-doing" },
  REVIEW: { label: "검토 요청", cls: "st-review" },
  DONE: { label: "완료", cls: "st-done" },
};
export const DIFF_LABEL = { 1: ["하", "pill-easy"], 2: ["중", "pill-mid"], 3: ["상", "pill-hard"] };

export const pillHtml = (text, cls) => `<span class="mpill ${cls}">${escapeHtml(text)}</span>`;
