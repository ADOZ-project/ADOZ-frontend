// 리포트 생성기 (Figma 리포트생성기 report.html): 프로젝트 정보·5각형 역량·팀원별 기여도·분석 카드·PDF
import { stateViewHtml, showApiError } from "../state-view.js";
import { api, download, requireLogin } from "../api.js";
import { PAGES } from "../config.js";
import { mountLayout } from "../layout.js";
import { escapeHtml, getQuery, parseUtc, todayKst } from "../common.js";
import { toast, bone } from "../ui.js";
import { characterHtml, toneOf, getLastTeamId, setLastTeamId, reportUrl } from "../team.js";
import { projectMenuHtml } from "../project-menu.js";

requireLogin();
const $ = (id) => document.getElementById(id);
const CARDS_PER_PAGE = 4;

const state = { team: null, scores: [], tasks: [], firstAt: null, page: 0 };

const pct = (v) => Math.round((v ?? 0) * 100);
const dotDate = (d) => d.replaceAll("-", ".");
const kstDate = (iso) => new Date(parseUtc(iso).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

// ---------- 프로젝트 정보 ----------
function renderInfo() {
  const { team, scores, tasks, firstAt } = state;
  const real = tasks.filter((t) => t.status !== "DRAFT");
  const progress = real.length ? Math.round((real.filter((t) => t.status === "DONE").length / real.length) * 100) : 0;
  const [y, m, d] = todayKst().split("-").map(Number);

  let period = "-";
  if (firstAt || team.deadline) {
    const start = firstAt ? dotDate(kstDate(firstAt)) : "";
    const end = team.deadline ? dotDate(team.deadline) : "진행 중";
    const weeks =
      firstAt && team.deadline
        ? Math.max(1, Math.ceil((new Date(team.deadline) - new Date(kstDate(firstAt))) / (7 * 86400000)))
        : null;
    period = `${start} ~ ${end} (${weeks ? `총 ${weeks}주 / ` : ""}진척률 ${progress}%)`;
  }

  const names = team.members.map((mem) => mem.name).join(", ");
  const rows = [
    ["문서 제목", `${escapeHtml(team.name)} 기여도 증명 리포트`],
    ["발급 일자", `${y}년 ${m}월 ${d}일`],
    ["프로젝트명", escapeHtml(team.name)],
    ["교과목 / 소속", team.subject ? escapeHtml(team.subject) : null],
    ["진행 기간", escapeHtml(period)],
    ["참여 팀원", `${team.members.length}명 (${escapeHtml(names)})`],
  ];
  $("info").innerHTML = rows
    .map(([k, v]) => `<dt>${k}</dt><dd${v === null ? ' class="is-empty"' : ""}>${v ?? "-"}</dd>`)
    .join("");
}

// ---------- 5각형 레이더 ----------
const AXES = [
  { label: "회의 참여도", value: (s) => (s.speech_share ?? 0) * 100 },
  { label: "작업 완수율", value: (s) => (s.tasks_assigned ? (s.tasks_done / s.tasks_assigned) * 100 : 0) },
  { label: "자료 기여도", value: (s) => (s.upload_share ?? 0) * 100 },
  { label: "마감 준수율", value: (s) => (s.on_time_rate ?? 0) * 100 },
  { label: "피드백 기여도", value: (s) => (s.feedback_share ?? 0) * 100 },
];

function renderRadar() {
  const W = 520;
  const H = 214;
  const cx = W / 2;
  const cy = 112;
  const R = 78;
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length;
  const pt = (i, r) => [cx + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))];
  const poly = (r) => AXES.map((_, i) => pt(i, r).map((n) => n.toFixed(1)).join(",")).join(" ");

  const rings = [0.2, 0.4, 0.6, 0.8, 1].map((k) => `<polygon points="${poly(R * k)}" fill="none" stroke="#e6e8ee" stroke-width="1" />`);
  const spokes = AXES.map((_, i) => {
    const [x, y] = pt(i, R);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#eceef3" />`;
  });
  // 점수가 높은 팀원이 아래에 깔리도록 큰 면부터 그린다
  const shapes = [...state.scores]
    .map((s) => ({ s, tone: toneOf(s.user_id), area: AXES.reduce((a, ax) => a + ax.value(s), 0) }))
    .sort((a, b) => b.area - a.area)
    .map(({ s, tone }) => {
      const points = AXES.map((ax, i) => pt(i, (Math.min(100, ax.value(s)) / 100) * R).map((n) => n.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${points}" fill="${tone.chart}" fill-opacity="0.1" stroke="${tone.chart}" stroke-width="1.4" stroke-linejoin="round"><title>${escapeHtml(s.name)}</title></polygon>`;
    });
  const labels = AXES.map((ax, i) => {
    const [x, y] = pt(i, R + 16);
    const anchor = Math.abs(x - cx) < 6 ? "middle" : x > cx ? "start" : "end";
    const dy = i === 0 ? -2 : i >= 2 && i <= 3 ? 12 : 4;
    return `<text x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}">${ax.label}</text>`;
  });

  const legend = state.scores
    .map((s) => `<span><i style="background:${toneOf(s.user_id).chart}"></i>${escapeHtml(s.name)}</span>`)
    .join("");

  $("radar").innerHTML = `
    <svg class="radar-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="팀원별 5각형 핵심 역량 비교">
      ${rings.join("")}${spokes.join("")}${shapes.join("")}${labels.join("")}
    </svg>
    <div class="radar-legend">${legend}</div>`;
}

// ---------- 팀원별 최종 기여도 막대 ----------
function renderBars() {
  const axis = [100, 80, 60, 40, 20, 0].map((n) => `<span>${n}</span>`).join("");
  const cols = state.scores
    .map((s) => {
      const t = toneOf(s.user_id);
      const v = Math.round(s.total ?? 0);
      return `<div class="bar-col"><span class="bar-val" style="bottom:calc(${v}% + 4px)">${v}%</span>
        <div class="bar-fill" style="--c:${t.chart};height:max(${v}%, 4px)"></div></div>`;
    })
    .join("");
  const names = state.scores.map((s) => `<span>${escapeHtml(s.name)}</span>`).join("");
  $("bars").innerHTML = `
    <div class="bars"><div class="bar-axis">${axis}</div>${cols}</div>
    <div class="bar-names">${names}</div>`;
}

// ---------- 표 ----------
function onTimeChip(rate) {
  if (rate === null || rate === undefined) return `<span class="pct-chip is-none">-</span>`;
  const p = pct(rate);
  return `<span class="pct-chip ${p >= 100 ? "is-green" : p >= 80 ? "is-yellow" : "is-blue"}">${p}%</span>`;
}

function renderTable() {
  const rows = state.scores
    .map((s, i) => {
      const t = toneOf(s.user_id);
      const doneRate = s.tasks_assigned ? Math.round((s.tasks_done / s.tasks_assigned) * 100) : null;
      return `<tr>
        <td><span class="cell-name"><span class="char" style="--char-bg:${t.charBg}"><img src="/assets/images/characters/${t.key}.svg" alt="" /></span>${escapeHtml(s.name)}</span></td>
        <td><span class="cell-main" style="color:${t.chart}">${pct(s.speech_share)}%</span><span class="cell-sub">${(s.speech_chars ?? 0).toLocaleString("ko-KR")}자</span></td>
        <td><span class="cell-main">${s.tasks_done}건 / ${s.tasks_assigned}건</span><span class="cell-sub" style="color:${t.chart}">${doneRate === null ? "배정 없음" : `${doneRate}% 완수`}</span></td>
        <td><span class="cell-main">자료 ${(s.upload_chars ?? 0).toLocaleString("ko-KR")}자</span><span class="cell-sub">자료 비중 ${pct(s.upload_share)}%</span></td>
        <td>${onTimeChip(s.on_time_rate)}</td>
        <td><span class="final-pct" style="--c:${t.chart}">${Math.round(s.total ?? 0)}%${i === 0 && s.total > 0 ? `<span class="rank-badge">1위</span>` : ""}</span></td>
      </tr>`;
    })
    .join("");
  $("table").innerHTML = `<table class="rp-table">
    <thead><tr><th>팀원</th><th>회의 발언량</th><th>완료 태스크</th><th>산출물/작성량</th><th>마감 준수율</th><th>최종 기여도</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

// ---------- 분석 카드 ----------
// 서버의 AI 평가 코멘트(Score.ai_comment)를 쓰고, 없을 때만 기여도 수치로 문장을 만든다
function cardLines(s, rank) {
  const late = s.on_time_rate === null || s.on_time_rate === undefined ? null : pct(s.on_time_rate);
  return [
    `회의 발언 비중 ${pct(s.speech_share)}% · 자료 ${(s.upload_chars ?? 0).toLocaleString("ko-KR")}자 작성`,
    `할 일 ${s.tasks_assigned}건 중 ${s.tasks_done}건 완료${late === null ? "" : late >= 100 ? " · 마감 지연 없음" : ` · 마감 준수율 ${late}%`}`,
    `팀 기여도 ${rank}위, 종합 ${Math.round(s.total ?? 0)}%를 기록했어요`,
  ];
}

function renderCards() {
  const pages = Math.max(1, Math.ceil(state.scores.length / CARDS_PER_PAGE));
  state.page = Math.min(state.page, pages - 1);
  const from = state.page * CARDS_PER_PAGE;
  const leaderIds = new Set(state.team.members.filter((m) => m.role === "leader").map((m) => m.user_id));

  $("cards").innerHTML = state.scores.length
    ? state.scores
        .slice(from, from + CARDS_PER_PAGE)
        .map((s, k) => {
          const rank = from + k + 1;
          const t = toneOf(s.user_id);
          const tags = [s.persona, rank === 1 && s.total > 0 ? "기여도 1위" : s.on_time_rate === 1 ? "마감 준수" : null].filter(Boolean);
          return `<article class="an-card" style="--c:${t.text};--bg-c:${t.bg}">
            <img src="/assets/images/characters/${t.key}-mascot.svg" alt="" />
            <div>
              <div class="an-tags">${tags.map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div>
              <h3 class="an-name">${escapeHtml(s.name)}<small>${leaderIds.has(s.user_id) ? "팀장" : "팀원"}</small></h3>
              <p class="an-label">기여도 분석</p>
              <p class="an-text">${(s.ai_comment ? [s.ai_comment] : cardLines(s, rank)).map((l) => `<span>${escapeHtml(l)}</span>`).join("")}</p>
            </div>
          </article>`;
        })
        .join("")
    : `<p class="cards-empty">아직 분석할 팀원이 없어요</p>`;

  $("cards-prev").disabled = state.page === 0;
  $("cards-next").disabled = state.page >= pages - 1;
}

// Figma 24-03: 완료한 할 일·발언·자료가 아직 하나도 없을 때
const hasNoData = () =>
  state.scores.every((s) => !s.tasks_done && !s.tasks_assigned && !s.speech_share && !s.upload_chars && !(s.total > 0));

function renderEmpty() {
  document.querySelector(".report-left").innerHTML = `<div class="rp-card rp-empty">${stateViewHtml({
    char: "d",
    title: "아직 기여도 데이터가 없어요",
    lines: ["할 일을 완료하고 회의록을 올리면", "팀원별 기여도와 역량 그래프가 채워져요"],
    buttons: [{ label: "회의록 올리기", href: `/pages/meeting-upload.html?team=${state.team.id}`, kind: "soft" }],
  })}</div>`;
  $("cards").innerHTML = state.team.members
    .map(
      (m) => `<article class="seed-card">
        ${characterHtml({ user_id: m.user_id, character: m.character })}
        <div><h3>${escapeHtml(m.name)}</h3><span class="seed-tag">탐색 중인 새싹형</span><p>데이터가 쌓이면 협업 성향을 알려 드릴게요</p></div>
      </article>`,
    )
    .join("");
  $("cards-prev").disabled = $("cards-next").disabled = true;
}

function renderAll() {
  document.title = `${state.team.name} 기여도 리포트 | ADOZ`;
  if (hasNoData()) return renderEmpty();
  renderInfo();
  renderRadar();
  renderBars();
  renderTable();
  renderCards();
}

function renderSkeleton() {
  $("info").innerHTML = Array.from({ length: 6 }, () => `<dt>${bone(60, 16)}</dt><dd>${bone(200, 16)}</dd>`).join("");
  $("radar").innerHTML = `<div style="margin:auto">${bone(220, 180, 20)}</div>`;
  $("bars").innerHTML = bone("100%", 190, 12);
  $("table").innerHTML = `<div style="padding:16px">${bone("100%", 170, 12)}</div>`;
  $("cards").innerHTML = `<p class="cards-empty">AI가 기여도를 분석하고 있어요. 처음에는 몇 초 걸릴 수 있어요...</p>`;
  $("cards").innerHTML = Array.from({ length: 3 }, () => bone("100%", 167, 14)).join("");
}

function bindActions() {
  $("cards-prev").addEventListener("click", () => {
    state.page -= 1;
    renderCards();
  });
  $("cards-next").addEventListener("click", () => {
    state.page += 1;
    renderCards();
  });

  $("share-btn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast.success("링크를 복사했어요");
    } catch {
      toast.error("링크를 복사하지 못했어요. 주소창의 주소를 직접 복사해 주세요");
    }
  });

  // PDF는 GET이 아니라 POST, 생성에 몇 초 걸림 (AI 코멘트 포함) → 90초까지 기다린다
  $("pdf-btn").addEventListener("click", async () => {
    const btn = $("pdf-btn");
    btn.disabled = true;
    $("pdf-label").textContent = "PDF 만드는 중…";
    try {
      await download(`/teams/${state.team.id}/report`, {
        method: "POST",
        fallbackName: `${state.team.name}_기여도리포트.pdf`,
        timeout: 90000,
      });
      toast.success("PDF를 내려받았어요");
    } catch (err) {
      toast.error(err.message);
    } finally {
      btn.disabled = false;
      $("pdf-label").textContent = "PDF 다운로드";
    }
  });
}

async function init() {
  let teams;
  try {
    teams = await api.get("/teams");
  } catch (err) {
    mountLayout({ menuHtml: projectMenuHtml([], null, "report") });
    toast.error(err.message);
    return;
  }
  if (!teams.length) return location.replace(PAGES.teamStart);

  const wanted = Number(getQuery("team")) || getLastTeamId();
  const current = teams.find((t) => t.id === wanted) || teams[0];
  setLastTeamId(current.id);
  if (Number(getQuery("team")) !== current.id) history.replaceState(null, "", reportUrl(current.id));

  mountLayout({ menuHtml: projectMenuHtml(teams, current.id, "report") });
  bindActions();
  renderSkeleton();

  try {
    const [team, scores, tasks, hist] = await Promise.all([
      api.get(`/teams/${current.id}`),
      api.get(`/teams/${current.id}/contributions`),
      api.get(`/teams/${current.id}/tasks`).catch(() => []),
      api.get(`/teams/${current.id}/contributions/history`).catch(() => []), // 시작일은 team.created_at, 이력은 없어도 됨
    ]);
    Object.assign(state, { team, scores, tasks, firstAt: team.created_at ?? hist[0]?.at ?? null });
    renderAll();
  } catch (err) {
    if (!showApiError(document.querySelector(".report-grid"), err, { retry: () => location.reload() })) {
      document.querySelector(".report-grid").innerHTML = `<div class="report-empty"><strong>리포트를 불러오지 못했어요</strong>${escapeHtml(err.message)}</div>`;
    }
  }
}
init();
