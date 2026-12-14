// 07-01 팀 입장 완료 (초대 코드·링크로 들어온 직후)
import { api, requireLogin } from "../api.js";
import { getUser } from "../session.js";
import { PAGES } from "../config.js";
import { escapeHtml, getQuery, daysUntil, fmtShortDate } from "../common.js";
import { characterHtml, nearestTask, projectUrl, joinNames } from "../team.js";
import { toast } from "../ui.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const teamId = Number(getQuery("team"));
if (!teamId) location.replace(PAGES.teamStart);

// Figma confetti 위치·색
const CONFETTI = [
  ["bar", 0, 36, "#FF5E7C", -25],
  ["", 7, 6, "#458CFF"],
  ["", 2, 98, "#FFC53D"],
  ["bar", 90, 4, "#20B26B", -15],
  ["bar", 98, 42, "#458CFF", 25],
  ["", 94, 108, "#9D5CFF"],
];
const confettiHtml = () =>
  `<span class="confetti" aria-hidden="true">${CONFETTI.map(
    ([cls, x, y, color, rot = 0]) =>
      `<i class="${cls}" style="left:${x}%;top:${y}px;background:${color};transform:rotate(${rot}deg)"></i>`,
  ).join("")}</span>`;

// 마감 표기: 오늘이면 "오늘", 아니면 "12.20"
const dueLabel = (date) => (daysUntil(date) === 0 ? "오늘" : daysUntil(date) === 1 ? "내일" : fmtShortDate(date));

async function load() {
  const me = getUser();
  try {
    const [team, tasks] = await Promise.all([
      api.get(`/teams/${teamId}`),
      api.get(`/teams/${teamId}/tasks`).catch(() => []),
    ]);
    // 나를 맨 앞에
    const members = [...team.members].sort((a, b) => (b.user_id === me?.id) - (a.user_id === me?.id));
    $("members").innerHTML =
      members
        .slice(0, 5)
        .map(
          (m) => `<span class="joined-member${m.user_id === me?.id ? " is-me" : ""}">
                    ${characterHtml(m)}${m.user_id === me?.id ? "나" : escapeHtml(m.name)}</span>`,
        )
        .join("") + confettiHtml();

    $("title").textContent = `'${team.name}' 팀에 들어왔어요!`;
    const others = members.filter((m) => m.user_id !== me?.id).map((m) => m.name);
    const lines = [];
    if (others.length) lines.push(`${joinNames(others)} 님과 함께해요.`);
    const next = nearestTask(tasks);
    if (next) lines.push(`가장 가까운 마감은 ${dueLabel(next.due_date)}, ${next.title}이에요`);
    $("desc").textContent = lines.join("\n");
    $("go").href = projectUrl(team.id);
  } catch (err) {
    toast.error(err.message);
    $("members").innerHTML = "";
    $("title").textContent = "팀 정보를 불러오지 못했어요";
    $("go").href = PAGES.project;
  }
}
load();
