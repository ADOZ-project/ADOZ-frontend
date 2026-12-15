// 일정 추가 모달 (Figma 09-05): 일정 이름·프로젝트·날짜·시간·알림 → 서버에 저장
import { escapeHtml, todayKst } from "./common.js";
import { openShell, toast } from "./ui.js";
import { characterHtml } from "./team.js";
import { addEvent } from "./schedule.js";

const icon = (name) => `<span class="icon" style="--icon-url:url('/assets/icons/${name}.svg')" aria-hidden="true"></span>`;
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const ALARMS = [
  [0, "알림 없음"],
  [10, "10분 전"],
  [30, "30분 전"],
  [60, "1시간 전"],
];

const fmtDay = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEK[new Date(y, m - 1, d).getDay()]})`;
};

/**
 * @param {{teams:Array, date?:string, teamId?:number, onSaved?:(ev)=>void}} opts
 */
export function openEventModal({ teams, date = todayKst(), teamId, onSaved }) {
  if (!teams.length) return toast.info("프로젝트에 참여하면 일정을 추가할 수 있어요");
  let day = date;
  let team = teams.find((t) => t.id === teamId) ?? teams[0];
  let alarm = 30;

  const { box, close } = openShell(
    `<form class="modal task-form" novalidate>
      <header class="tf-head">
        <h2 class="tf-title" id="ev-title">일정 추가</h2>
        <button type="button" class="tf-close" data-act="cancel" aria-label="닫기">${icon("close")}</button>
      </header>
      <label class="tf-field"><span class="tf-label">일정 이름</span>
        <input name="title" maxlength="100" placeholder="예) 디자인 QA 회의" autocomplete="off" />
        <span class="tf-hint is-error" hidden>일정 이름을 입력해 주세요</span>
      </label>
      <div class="tf-field"><span class="tf-label">프로젝트</span>
        <div class="tf-select" data-team>
          <button type="button" class="tf-control" aria-haspopup="listbox" aria-expanded="false"><span class="tf-value"></span>${icon("chevron-down")}</button>
          <ul class="tf-menu" role="listbox" hidden>
            ${teams.map((t) => `<li><button type="button" role="option" data-tid="${t.id}">${escapeHtml(t.name)}</button></li>`).join("")}
          </ul>
        </div>
      </div>
      <div class="ev-two">
        <div class="tf-field"><span class="tf-label">날짜</span>
          <div class="tf-control tf-date">
            <button type="button" class="tf-date-open" data-act="date">${icon("calendar")}<span class="tf-date-text"></span></button>
            <input type="date" name="date" tabindex="-1" aria-hidden="true" />
          </div>
        </div>
        <div class="tf-field"><span class="tf-label">시간</span>
          <div class="tf-control ev-time">
            ${icon("calendar")}
            <input type="time" name="start" value="14:00" aria-label="시작 시간" />
            <span>–</span>
            <input type="time" name="end" value="15:00" aria-label="끝나는 시간" />
          </div>
        </div>
      </div>
      <div class="tf-field"><span class="tf-label">함께하는 사람</span>
        <div class="ev-people" data-people></div>
      </div>
      <div class="tf-field"><span class="tf-label">알림</span>
        <div class="ev-alarms" role="radiogroup" aria-label="알림">
          ${ALARMS.map(([v, l]) => `<button type="button" class="ev-chip${v === alarm ? " is-on" : ""}" role="radio" aria-checked="${v === alarm}" data-alarm="${v}">${l}</button>`).join("")}
        </div>
        <span class="tf-hint is-error" data-time-err hidden>끝나는 시간이 시작보다 늦어야 해요</span>
      </div>
      <div class="tf-buttons">
        <button type="button" class="tf-btn is-cancel" data-act="cancel">취소</button>
        <button type="submit" class="tf-btn is-submit" disabled>추가하기</button>
      </div>
    </form>`,
    "ev-title",
  );

  const $ = (sel) => box.querySelector(sel);
  const title = $("[name=title]");
  const submit = $("[type=submit]");
  const dateInput = $("[name=date]");
  const start = $("[name=start]");
  const end = $("[name=end]");
  box.querySelectorAll("[data-act=cancel]").forEach((b) => b.addEventListener("click", close));
  setTimeout(() => title.focus());

  const syncTeam = () => {
    $("[data-team] .tf-value").innerHTML = `<i class="ev-dot"></i>${escapeHtml(team.name)}`;
    $("[data-people]").innerHTML =
      `<span class="ev-faces">${team.members.slice(0, 5).map((m) => characterHtml(m)).join("")}</span><span>팀원 ${team.members.length}명 모두</span>`;
  };
  const syncDate = () => {
    $(".tf-date-text").textContent = fmtDay(day);
    dateInput.value = day;
  };
  const check = () => {
    const bad = !!start.value && !!end.value && end.value <= start.value;
    $("[data-time-err]").hidden = !bad;
    submit.disabled = !title.value.trim() || !start.value || !end.value || bad;
  };
  syncTeam();
  syncDate();
  check();

  title.addEventListener("input", () => {
    $(".tf-hint.is-error").hidden = true;
    check();
  });
  [start, end].forEach((i) => i.addEventListener("input", check));

  // 프로젝트 드롭다운
  const menu = $("[data-team] .tf-menu");
  const btn = $("[data-team] .tf-control");
  const setMenu = (open) => {
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", open);
  };
  btn.addEventListener("click", () => setMenu(menu.hidden));
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tid]");
    if (!b) return;
    team = teams.find((t) => t.id === Number(b.dataset.tid));
    syncTeam();
    setMenu(false);
  });
  box.addEventListener("click", (e) => {
    if (!e.target.closest("[data-team]")) setMenu(false);
  });

  // 날짜 (숨긴 date input의 선택창)
  $("[data-act=date]").addEventListener("click", () => (dateInput.showPicker ? dateInput.showPicker() : dateInput.focus()));
  dateInput.addEventListener("change", () => {
    if (dateInput.value) day = dateInput.value;
    syncDate();
  });

  // 알림
  $(".ev-alarms").addEventListener("click", (e) => {
    const b = e.target.closest("[data-alarm]");
    if (!b) return;
    alarm = Number(b.dataset.alarm);
    box.querySelectorAll("[data-alarm]").forEach((x) => {
      x.classList.toggle("is-on", x === b);
      x.setAttribute("aria-checked", x === b);
    });
  });

  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const ev = await addEvent({ title: title.value.trim(), team_id: team.id, date: day, start: start.value, end: end.value, alarm });
      close();
      toast.success("일정을 추가했어요");
      onSaved?.(ev);
    } catch (err) {
      submit.disabled = false;
      toast.error(err.message || "일정을 추가하지 못했어요");
    }
  });
}
