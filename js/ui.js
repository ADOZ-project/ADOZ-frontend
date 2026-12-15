// 공통 UI: 토스트, 확인 모달, 스켈레톤 (Figma 11 공통)
import { escapeHtml } from "./common.js";

// ---------- 토스트 (11-03) ----------

const TOAST_ICONS = {
  success: `<svg class="toast-icon" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#20B26B"/><path d="M5.6 9.2 7.9 11.4 12.4 6.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  error: `<svg class="toast-icon" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#F04452"/><path d="M9 5v5" stroke="#fff" stroke-width="2.06" stroke-linecap="round"/><circle cx="9" cy="12.9" r="1.1" fill="#fff"/></svg>`,
  info: `<svg class="toast-icon" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#458CFF"/><circle cx="9" cy="5.1" r="1.1" fill="#fff"/><path d="M9 8v5" stroke="#fff" stroke-width="2.06" stroke-linecap="round"/></svg>`,
};

function toastStack() {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    stack.setAttribute("role", "status");
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }
  return stack;
}

/**
 * 토스트 띄우기
 * @param {string} message
 * @param {{type?: "success"|"error"|"info"|"plain", action?: string, onAction?: Function, duration?: number}} opts
 *   type "plain"은 아이콘 없음 (되돌리기 토스트)
 */
export function toast(message, { type = "success", action, onAction, duration = 3000 } = {}) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML =
    (TOAST_ICONS[type] || "") +
    `<span>${escapeHtml(message)}</span>` +
    (action ? `<button type="button" class="toast-action">${escapeHtml(action)}</button>` : "");

  const close = () => {
    el.classList.add("is-leaving");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  };
  if (action) {
    el.querySelector(".toast-action").addEventListener("click", () => {
      close();
      onAction?.();
    });
  }
  toastStack().appendChild(el);
  setTimeout(close, action ? duration + 2000 : duration);
  return close;
}

toast.success = (m, o) => toast(m, { ...o, type: "success" });
toast.error = (m, o) => toast(m, { ...o, type: "error" });
toast.info = (m, o) => toast(m, { ...o, type: "info" });

// ---------- 확인 모달 (11-02) ----------

/**
 * 확인 모달. 확인을 누르면 true, 취소·바깥 클릭·Esc면 false
 * @param {{title: string, description?: string, confirmText?: string, cancelText?: string, danger?: boolean}} opts
 * @returns {Promise<boolean>}
 */
export function confirmModal({ title, description = "", confirmText = "확인", cancelText = "취소", danger = false }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const dim = document.createElement("div");
    dim.className = "modal-dim";
    dim.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
        <h2 class="modal-title" id="modal-title">${escapeHtml(title)}</h2>
        ${description ? `<p class="modal-desc">${escapeHtml(description)}</p>` : ""}
        <div class="modal-buttons">
          <button type="button" class="btn btn-gray" data-act="cancel">${escapeHtml(cancelText)}</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-act="ok">${escapeHtml(confirmText)}</button>
        </div>
      </div>`;

    const done = (result) => {
      document.removeEventListener("keydown", onKey);
      dim.remove();
      prevFocus?.focus?.();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") done(false);
    };

    dim.addEventListener("click", (e) => {
      if (e.target === dim) done(false);
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act) done(act === "ok");
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(dim);
    dim.querySelector(".modal").focus(); // 키보드 사용자는 Tab으로 버튼 이동
  });
}

// 모달 틀: 바깥 클릭·Esc로 닫힘
export function openShell(html, labelId, dimClass = "") {
  const prevFocus = document.activeElement;
  const dim = document.createElement("div");
  dim.className = `modal-dim ${dimClass}`.trim();
  dim.innerHTML = html;
  const box = dim.firstElementChild;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", labelId);
  box.tabIndex = -1;

  const onKey = (e) => {
    // 확인 모달이 위에 떠 있으면 그쪽이 먼저 닫힌다
    if (e.key === "Escape" && document.querySelectorAll(".modal-dim").length === 1) close();
  };
  const close = () => {
    document.removeEventListener("keydown", onKey);
    dim.remove();
    prevFocus?.focus?.();
  };
  dim.addEventListener("mousedown", (e) => {
    if (e.target === dim) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(dim);
  box.focus();
  return { dim, box, close };
}

// ---------- 스켈레톤 (11-01) ----------

// 뼈대 한 줄. 예) bone(180, 18) → <span class="bone" style="width:180px;height:18px">
export function bone(width, height, radius = 8) {
  const w = typeof width === "number" ? `${width}px` : width;
  return `<span class="bone" style="width:${w};height:${height}px;border-radius:${radius}px"></span>`;
}

// 버튼을 잠깐 잠그고 작업 실행 (중복 클릭 방지)
export async function withBusy(button, work, busyText) {
  const original = button.textContent;
  button.disabled = true;
  if (busyText) button.textContent = busyText;
  try {
    return await work();
  } finally {
    button.disabled = false;
    if (busyText) button.textContent = original;
  }
}
