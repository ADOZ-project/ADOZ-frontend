// 팀플 전용 Q&A 캐릭터 (Figma 10)
// 챗봇 API가 없어서 지금 있는 API(할 일·회의록·팀)로 답하는 규칙 기반 임시 챗봇 (BACKEND_REQUESTS.md)
import { api } from "./api.js";
import { todayKst, daysUntil, fmtDday, parseUtc } from "./common.js";
import { PAGES } from "./config.js";
import { pointsOf, projectUrl } from "./team.js";

export const BOTS = [
  {
    key: "a", name: "아티", role: "마감 매니저", color: "#FF5E7C", bg: "#FFE9EE",
    intro: "팀 마감이랑 일정을 챙겨 드려요. 이렇게 물어보세요",
    suggest: ["이번 주 내 할 일 정리해 줘", "오늘 마감 있는 거 알려 줘", "팀원들 진행 상황 보여 줘"],
    quick: ["오늘 마감 알려 줘", "팀원 진행 상황 보기", "마감 연장 요청하기", "독촉 알림 끄기"],
  },
  {
    key: "d", name: "도도", role: "회의록 비서", color: "#F5A524", bg: "#FFF4DC",
    intro: "회의 내용을 정리하고 기억해 드려요. 이렇게 물어보세요",
    suggest: ["최근 회의 요약해 줘", "회의에서 정해진 할 일 알려 줘", "지금까지 회의 목록 보여 줘"],
    quick: ["최근 회의 요약", "회의에서 정해진 할 일", "회의 목록", "새 회의 시작하기"],
  },
  {
    key: "o", name: "오리", role: "역할 분배 도우미", color: "#975CFF", bg: "#F1E9FF",
    intro: "팀 역할이 공평하게 나뉘었는지 봐 드려요. 이렇게 물어보세요",
    suggest: ["내가 맡은 일 보여 줘", "팀원별 포인트 비교해 줘", "아직 담당자 없는 일 있어?"],
    quick: ["내가 맡은 일", "팀원별 포인트", "담당자 없는 일", "AI 업무 분배기 열기"],
  },
  {
    key: "z", name: "지니", role: "자료 조사원", color: "#3795FF", bg: "#E5F0FF",
    intro: "팀 자료를 찾고 정리해 드려요. 이렇게 물어보세요",
    suggest: ["팀 자료실 어디서 봐?", "자료 올리는 방법 알려 줘", "레퍼런스 찾아 줘"],
    quick: ["팀 자료실 열기", "자료 올리는 방법", "레퍼런스 찾아 줘"],
  },
];
export const botOf = (key) => BOTS.find((b) => b.key === key) ?? BOTS[0];

// "맹제우" → "제우" (Figma "제우 님")
export const callName = (name = "") => (name.length >= 3 ? name.slice(1) : name);

const has = (text, ...words) => words.some((w) => text.includes(w));
const isOpen = (t) => t.status === "TODO" || t.status === "DOING";
const byDue = (a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999");

function dueCard(t) {
  const n = daysUntil(t.due_date);
  const [, m, d] = t.due_date.split("-").map(Number);
  return {
    dday: fmtDday(t.due_date),
    tone: n <= 0 ? "red" : n <= 3 ? "orange" : "blue",
    title: t.title,
    sub: n === 0 ? "오늘까지" : n < 0 ? `${m}월 ${d}일 (지남)` : `${m}월 ${d}일까지`,
  };
}

// ---------- 아티: 마감 매니저 ----------
async function ati(text, { me, team }) {
  const nick = callName(me.name);
  if (has(text, "연장")) {
    return { text: "마감 연장은 팀장님과 먼저 이야기해 보는 게 좋아요. 연장 요청 보내기 기능은 아직 준비 중이라, 작업 보드에서 할 일의 마감일을 바꿀 수 있어요.", link: { href: projectUrl(team.id), label: "작업 보드 열기" } };
  }
  if (has(text, "독촉", "알림 끄", "알림 꺼")) {
    const key = `adoz_profile_${me.id}`;
    const p = JSON.parse(localStorage.getItem(key) || "{}");
    p.notiMascot = false;
    localStorage.setItem(key, JSON.stringify(p));
    return { text: "알겠어요, 독촉 알림을 껐어요. 다시 켜고 싶으면 마이페이지에서 바꿀 수 있어요.", link: { href: PAGES.mypage, label: "마이페이지 열기" } };
  }
  if (has(text, "팀원", "진행")) {
    const tasks = (await api.get(`/teams/${team.id}/tasks`)).filter((t) => t.status !== "DRAFT");
    if (!tasks.length) return { text: "아직 팀에 배정된 할 일이 없어요. 회의를 하고 할 일을 나눠 보세요!" };
    const rows = team.members.map((m) => {
      const mine = tasks.filter((t) => t.assignee_id === m.user_id);
      const done = mine.filter((t) => t.status === "DONE").length;
      return { name: m.name, done, all: mine.length };
    });
    const allDone = tasks.filter((t) => t.status === "DONE").length;
    return {
      text: `'${team.name}' 팀은 할 일 ${tasks.length}개 중 ${allDone}개를 끝냈어요 (${Math.round((allDone / tasks.length) * 100)}%).`,
      cards: rows.map((r) => ({
        dday: r.all ? `${Math.round((r.done / r.all) * 100)}%` : "-",
        tone: r.all && r.done === r.all ? "blue" : "orange",
        title: r.name,
        sub: r.all ? `${r.all}개 중 ${r.done}개 완료` : "맡은 일이 없어요",
      })),
    };
  }
  const mine = (await api.get("/me/tasks")).filter((t) => isOpen(t) && t.due_date && t.team_id === team.id).sort(byDue);
  if (has(text, "오늘")) {
    const today = mine.filter((t) => t.due_date <= todayKst());
    if (!today.length) return { text: `${nick} 님, 오늘 마감인 일은 없어요. 여유 있을 때 다음 일을 미리 시작해 볼까요?` };
    return { text: `오늘까지 끝내야 하는 일이 ${today.length}개 있어요.`, cards: today.map(dueCard), after: "지금 시작하면 충분해요. 화이팅!" };
  }
  if (has(text, "이번 주", "이번주", "할 일", "할일", "정리")) {
    const week = mine.filter((t) => daysUntil(t.due_date) <= 7);
    if (!week.length) return { text: `이번 주 ${nick} 님 할 일은 없어요. 푹 쉬어도 돼요!` };
    const first = week[0];
    const n = daysUntil(first.due_date);
    return {
      text: `이번 주 ${nick} 님 할 일은 ${week.length}개예요. 급한 순서로 정리했어요.`,
      cards: week.slice(0, 5).map(dueCard),
      after: n <= 0 ? `'${first.title}'은 오늘 마감이에요. 지금 시작하면 넉넉해요!` : `가장 급한 '${first.title}'까지 ${n}일 남았어요.`,
    };
  }
  return null;
}

// ---------- 도도: 회의록 비서 ----------
async function dodo(text, { team }) {
  if (has(text, "새 회의", "회의 시작")) return { text: "새 회의를 열어 드릴게요. 회의가 끝나면 제가 요약해 둘게요!", link: { href: PAGES.meetings, label: "회의 화면 열기" } };
  const list = await api.get(`/teams/${team.id}/meetings`);
  if (!list.length) return { text: "아직 기록된 회의가 없어요. 첫 회의를 시작해 볼까요?", link: { href: PAGES.meetings, label: "회의 화면 열기" } };
  if (has(text, "목록")) {
    return {
      text: `지금까지 회의는 ${list.length}번 있었어요.`,
      cards: list.slice(0, 5).map((m) => ({ dday: m.confirmed ? "확정" : "초안", tone: m.confirmed ? "blue" : "orange", title: m.title, sub: m.meeting_date.replaceAll("-", ".") })),
    };
  }
  const last = await api.get(`/meetings/${list[0].id}`);
  if (has(text, "할 일", "할일", "정해진")) {
    const tasks = last.tasks.filter((t) => t.status !== "DRAFT");
    if (!tasks.length) return { text: `'${last.title}'에서 확정된 할 일은 아직 없어요.`, link: { href: PAGES.distributor, label: "AI 업무 분배기 열기" } };
    return {
      text: `'${last.title}'에서 정해진 할 일이에요.`,
      cards: tasks.slice(0, 5).map((t) => ({ dday: t.due_date ? fmtDday(t.due_date) : "-", tone: "blue", title: t.title, sub: t.assignee_name ? `담당 ${t.assignee_name}` : "담당자 미정" })),
    };
  }
  if (has(text, "요약", "회의", "정리")) {
    const lines = (last.summary || "").split("\n").map((s) => s.trim()).filter(Boolean);
    return { text: `'${last.title}' (${last.meeting_date.replaceAll("-", ".")}) 요약이에요.\n${lines.length ? lines.map((l) => `· ${l.replace(/^[-·•]\s*/, "")}`).join("\n") : "요약 내용이 없어요."}` };
  }
  return null;
}

// ---------- 오리: 역할 분배 도우미 ----------
async function ori(text, { me, team }) {
  if (has(text, "분배기")) return { text: "AI 업무 분배기를 열어 드릴게요. 룰렛으로 공평하게 나눠 봐요!", link: { href: PAGES.distributor, label: "AI 업무 분배기 열기" } };
  const tasks = (await api.get(`/teams/${team.id}/tasks`)).filter((t) => t.status !== "DRAFT");
  if (has(text, "담당자", "없는")) {
    const none = tasks.filter((t) => !t.assignee_id && t.status !== "DONE");
    if (!none.length) return { text: "담당자가 없는 일은 없어요. 모두 주인이 있어요!" };
    return { text: `담당자가 정해지지 않은 일이 ${none.length}개 있어요.`, cards: none.slice(0, 5).map((t) => ({ dday: `${pointsOf(t)}P`, tone: "orange", title: t.title, sub: t.due_date ? `${t.due_date.replaceAll("-", ".")} 마감` : "마감일 없음" })) };
  }
  if (has(text, "포인트", "비교", "공평")) {
    const rows = team.members
      .map((m) => ({ name: m.name, p: tasks.filter((t) => t.assignee_id === m.user_id).reduce((a, t) => a + pointsOf(t), 0) }))
      .sort((a, b) => b.p - a.p);
    const total = rows.reduce((a, r) => a + r.p, 0);
    if (!total) return { text: "아직 나눠 가진 일이 없어서 비교할 수 없어요." };
    const gap = rows[0].p - rows[rows.length - 1].p;
    return {
      text: "팀원별 업무 포인트예요 (상 30P · 중 20P · 하 10P).",
      cards: rows.map((r) => ({ dday: `${r.p}P`, tone: "blue", title: r.name, sub: `전체의 ${Math.round((r.p / total) * 100)}%` })),
      after: gap <= 20 ? "꽤 공평하게 나뉘었어요!" : `가장 많은 사람과 적은 사람이 ${gap}P 차이 나요. 다음 분배 때 조정해 보세요.`,
    };
  }
  if (has(text, "맡은", "내 역할", "내 일")) {
    const mine = tasks.filter((t) => t.assignee_id === me.id);
    if (!mine.length) return { text: "아직 맡은 일이 없어요. 분배기에서 일을 받아 볼까요?", link: { href: PAGES.distributor, label: "AI 업무 분배기 열기" } };
    const p = mine.reduce((a, t) => a + pointsOf(t), 0);
    return { text: `${callName(me.name)} 님은 ${mine.length}개, 모두 ${p}P를 맡고 있어요.`, cards: mine.slice(0, 5).map((t) => ({ dday: `${pointsOf(t)}P`, tone: t.status === "DONE" ? "blue" : "orange", title: t.title, sub: t.status === "DONE" ? "완료" : t.due_date ? `${t.due_date.replaceAll("-", ".")} 마감` : "마감일 없음" })) };
  }
  return null;
}

// ---------- 지니: 자료 조사원 ----------
async function zini(text, { team }) {
  if (has(text, "자료실", "어디")) return { text: "팀 자료는 작업 보드의 '완료 및 자료실' 칸과 할 일 상세 창에서 볼 수 있어요.", link: { href: projectUrl(team.id), label: "작업 보드 열기" } };
  if (has(text, "올리", "업로드", "방법")) return { text: "작업 보드에서 할 일을 눌러 상세 창을 열고, '자료' 영역에서 파일을 올리면 돼요. 올린 자료의 글자 수는 기여도에도 반영돼요!" };
  if (has(text, "레퍼런스", "찾아", "조사", "검색")) return { text: "레퍼런스 찾기는 아직 공부 중이에요. 곧 찾아 드릴 수 있게 준비하고 있어요!" };
  return null;
}

const HANDLERS = { a: ati, d: dodo, o: ori, z: zini };

/**
 * 여러 캐릭터의 규칙을 차례로 시도 (AI 비서가 Q&A 규칙을 빌려 씀). 아무도 못 알아들으면 null
 * @param {string[]} keys 예: ["d", "o"]
 */
export async function tryHandlers(keys, text, ctx) {
  const t = text.replace(/\s+/g, " ").trim();
  for (const k of keys) {
    const res = await HANDLERS[k](t, ctx);
    if (res) return res;
  }
  return null;
}

/**
 * 답변 만들기. API 오류는 그대로 던짐 (화면에서 10-04 답변 실패로 표시)
 * @returns {Promise<{text:string, cards?:Array, after?:string, link?:{href,label}}>}
 */
export async function answer(botKey, text, ctx) {
  const t = text.replace(/\s+/g, " ").trim();
  const res = await HANDLERS[botKey](t, ctx);
  if (res) return res;
  const bot = botOf(botKey);
  return { text: `음, 그건 아직 잘 모르겠어요. 저는 ${bot.role}라서 아래 질문을 잘 대답할 수 있어요!`, suggest: bot.suggest };
}

// 시간 비교용
export const msOf = (iso) => parseUtc(iso).getTime();
