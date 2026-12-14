// 나만의 캐릭터 고르기 (Figma 06은 호출 제한으로 못 봄 → 임시 스타일, DESIGN_REQUESTS.md)
// API.md 5.1: PATCH /me { character: "a"|"d"|"o"|"z" } → User
import { api, requireLogin } from "../api.js";
import { PAGES } from "../config.js";
import { getUser, refreshMe, safeNext } from "../session.js";
import { setCharacter } from "../characters.js";
import { characterOf } from "../team.js";
import { toast } from "../ui.js";

requireLogin();

const $ = (id) => document.getElementById(id);
const OPTIONS = [
  { key: "a", name: "아티", role: "마감 매니저" },
  { key: "d", name: "도도", role: "회의록 비서" },
  { key: "o", name: "오리", role: "역할 분배 도우미" },
  { key: "z", name: "지니", role: "자료 조사원" },
];
const params = new URLSearchParams(location.search);
// 마이페이지에서 왔으면(back=mypage) 거기로, 아니면 팀 시작하기로
const goNext = () => location.replace(params.get("back") === "mypage" ? PAGES.mypage : safeNext(PAGES.teamStart));

let me = getUser();
let selected = null;

function render() {
  $("grid").innerHTML = OPTIONS.map((o) => {
    const bg = characterOf(0, o.key).bg;
    return `<li><button type="button" class="char-card${o.key === selected ? " is-selected" : ""}" role="radio"
        aria-checked="${o.key === selected}" data-key="${o.key}" style="--char-bg:${bg}">
        <span class="char-face"><img src="/assets/images/characters/${o.key}-mascot.svg" alt="" /></span>
        <strong>${o.name}</strong><small>${o.role}</small>
      </button></li>`;
  }).join("");
}

$("grid").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-key]");
  if (!btn) return;
  selected = btn.dataset.key;
  $("msg").hidden = true;
  render();
  $("grid").querySelector(`[data-key="${selected}"]`).focus();
});

$("save").addEventListener("click", async () => {
  if (!selected) {
    $("msg").querySelector("span").textContent = "마음에 드는 캐릭터를 하나 골라 주세요";
    $("msg").hidden = false;
    return;
  }
  $("save").disabled = true;
  try {
    const updated = await api.patch("/me", { character: selected });
    setCharacter(updated.id, updated.character);
    await refreshMe().catch(() => {}); // 저장된 내 정보 갱신
    goNext();
  } catch (err) {
    $("save").disabled = false;
    toast.error(err.message);
  }
});

$("skip").addEventListener("click", goNext);

(async () => {
  me = await refreshMe().catch(() => me);
  selected = me?.character ?? null;
  render();
})();
