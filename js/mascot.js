// 캐릭터 조합: 몸통(body) × 표정(face) × 색상(color), 각각 a·d·o·z (Figma 06)
// 표정 = 그 캐릭터의 눈 + 눈썹·입·볼. 몸통의 눈 위치로 옮겨 붙인다.
import { PARTS } from "./mascot-parts.js";

export const KEYS = ["a", "d", "o", "z"];
export const NAMES = { a: "아티", d: "도도", o: "오리", z: "지니" };
// 색상: 몸통색 + 짙은 포인트색 (눈동자·표정·발)
export const COLORS = Object.fromEntries(KEYS.map((k) => [k, { body: PARTS[k].color, accent: PARTS[k].accent }]));
// 큰 미리보기 카드 배경·이름 글자색
export const TONES = {
  a: { bg: "#FFEFF3", text: "#E8456B", glow: "#FFD3DD" },
  d: { bg: "#FFF7E6", text: "#E8920C", glow: "#FFE7B3" },
  o: { bg: "#F3EBFF", text: "#7B3FE4", glow: "#E1D0FF" },
  z: { bg: "#E6F1FF", text: "#2F7BE5", glow: "#CFE3FF" },
};

const path = ([tx, ty, d], fill) => `<path transform="translate(${tx} ${ty})" d="${d}" fill="${fill}"/>`;

/** SVG 문자열. 같은 캐릭터·표정·색이면 원본 mascot과 똑같이 그려진다 */
export function mascotSvg({ body = "a", face = body, color = body } = {}, attrs = "") {
  const b = PARTS[body];
  const f = PARTS[face];
  const c = COLORS[color];
  const dx = b.eye[0] - f.eye[0];
  const dy = b.eye[1] - f.eye[1];
  const faceG = `<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)})">${f.eyes.map((p) => path(p, "#FFFFFF")).join("")}${f.pupils
    .map((p) => path(p, c.accent))
    .join("")}${f.expr.map((p) => path(p, c.accent)).join("")}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${(b.w + 4).toFixed(2)} ${(b.h + 4).toFixed(2)}" fill="none" overflow="visible" ${attrs}>${path(b.body, c.body)}${b.feet.map((p) => path(p, c.accent)).join("")}${faceG}</svg>`;
}

// ---------- 내가 꾸민 모양 (서버엔 몸통만 저장 → 표정·색·이름은 이 기기에만. BACKEND_REQUESTS.md) ----------
const LOOK_KEY = (id) => `adoz_look_${id}`;
export function getLook(userId) {
  try {
    const v = JSON.parse(localStorage.getItem(LOOK_KEY(userId)));
    if (v && KEYS.includes(v.face) && KEYS.includes(v.color)) return v;
  } catch {
    /* 없음 */
  }
  return null;
}
export const saveLook = (userId, look) => localStorage.setItem(LOOK_KEY(userId), JSON.stringify(look));

/** <img src>용 data URI */
export const mascotDataUrl = (look) => `data:image/svg+xml;utf8,${encodeURIComponent(mascotSvg(look))}`;
