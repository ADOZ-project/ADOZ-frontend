// 구글 로그인 버튼 (Google Identity Services)
// Figma 버튼 모양을 그대로 두려고, 구글이 그린 버튼을 투명하게 만들어 우리 버튼 위에 겹친다.
// 구글 클라우드 콘솔의 "승인된 JavaScript 원본"에 지금 주소(배포·localhost)가 있어야 동작한다.
import { GOOGLE_CLIENT_ID } from "./config.js";

const GSI_SRC = "https://accounts.google.com/gsi/client";
let loading = null;

function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => {
      loading = null;
      reject(new Error("구글 로그인을 불러오지 못했어요"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * @param {HTMLElement} button 우리 버튼 (Figma 모양)
 * @param {{onToken:(idToken:string)=>void, onError:(message:string)=>void}} handlers
 */
export async function mountGoogleButton(button, { onToken, onError }) {
  // 스크립트가 안 뜨면 우리 버튼을 눌렀을 때 안내
  const fallback = () => onError("구글 로그인을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요");
  button.addEventListener("click", fallback);
  try {
    await loadGsi();
  } catch {
    return;
  }
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (res) => (res?.credential ? onToken(res.credential) : onError("구글 로그인에 실패했어요")),
    ux_mode: "popup",
    cancel_on_tap_outside: true,
  });
  const wrap = document.createElement("div");
  wrap.className = "gsi-overlay";
  button.style.position = "relative";
  button.appendChild(wrap);
  const width = Math.min(400, Math.max(200, Math.round(button.offsetWidth)));
  // 구글 버튼은 최대 400px라서, 우리 버튼이 더 넓으면 가로로 늘려 버튼 전체를 덮는다
  wrap.style.setProperty("--sx", String(button.offsetWidth / width));
  wrap.style.setProperty("--sy", String(button.offsetHeight / 40));
  google.accounts.id.renderButton(wrap, {
    type: "standard",
    theme: "outline",
    size: "large",
    width,
    text: "continue_with",
    locale: "ko",
  });
  button.removeEventListener("click", fallback);
}
