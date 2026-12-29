import { ZipStoreBuilder } from "./zip-utils.js";

const baseConfig = window.DRIVEDOCK_CONFIG || {};

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const DIRECT_SETTINGS_KEY = "drivedock_direct_settings";
const AUTH_SESSION_KEY = "drivedock_auth_session";
const AUTH_VALIDITY_SKEW_MS = 15 * 1000;
const savedDirectSettings = readLocalJson(DIRECT_SETTINGS_KEY, {});
const CONFIG = Object.freeze({
  ...baseConfig,
  GOOGLE_CLIENT_ID: String(savedDirectSettings.GOOGLE_CLIENT_ID || baseConfig.GOOGLE_CLIENT_ID || "").trim(),
  DRIVE_FOLDER_ID: String(savedDirectSettings.DRIVE_FOLDER_ID || baseConfig.DRIVE_FOLDER_ID || "").trim(),
  DRIVE_FOLDER_NAME: String(savedDirectSettings.DRIVE_FOLDER_NAME || baseConfig.DRIVE_FOLDER_NAME || "").trim(),
  MAX_FILE_BYTES: Number(baseConfig.MAX_FILE_BYTES) || 524288000,
  UPLOAD_CHUNK_BYTES: Number(baseConfig.UPLOAD_CHUNK_BYTES) || 8388608,
});
const DEMO_MODE = false;
const APP_ID = "drivedock";
const APP_VERSION = "3.4.0"; // Version belongs to this script, independent of retained public config.
const APP_BUILD_DATE = "2026-12-29";
const APP_CACHE_NAME = `drivedock-v${APP_VERSION}`;
const VERSION_MANIFEST_URL = "./version.json";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
const GOOGLE_IDENTITY_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const GOOGLE_IDENTITY_LOAD_TIMEOUT_MS = 20000;
let googleIdentityLoadPromise = null;
const GOOGLE_OAUTH_SCOPE = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/drive",
].join(" ");
const PHOTO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
]);
const DRIVE_FILE_FIELDS = [
  "id",
  "name",
  "size",
  "fileExtension",
  "mimeType",
  "createdTime",
  "modifiedTime",
  "thumbnailLink",
  "webViewLink",
  "webContentLink",
  "parents",
  "trashed",
  "driveId",
  "appProperties",
  "capabilities(canEdit,canRename,canTrash,canDownload)",
  "owners(displayName,emailAddress)",
  "lastModifyingUser(displayName,emailAddress)",
].join(",");

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const ICONS = {
  trash: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  upload: "M12 16V3M7 8l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  install: "M5 16H3V3h18v13h-2M12 8v12m-4-4 4 4 4-4",
  refresh: "M20.5 10a8.6 8.6 0 0 0-14-4L4 9M4 4v5h5m-5.5 5a8.6 8.6 0 0 0 14 4l2.5-3m0 5v-5h-5",
  folder: "M2.5 7a2 2 0 0 1 2-2h5l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2ZM3 10h18",
  cloud: "M6 18a5 5 0 1 1 .5-10A6.5 6.5 0 0 1 19 10a4.1 4.1 0 0 1-1 8m-6 3V11m-4 4 4-4 4 4",
  pencil: "M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1zm10-10 4 4",
  search: "M17 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 16l6 5",
  sort: "M8 20V4m-4 4 4-4 4 4m4-4v16m-4-4 4 4 4-4",
  sun: "M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  close: "m6 6 12 12M6 18 18 6",
  chevron: "m6 9 6 6 6-6", plus: "M12 5v14M5 12h14", check: "m4 12 5 5L20 6",
  connect: "M8 16 16 8M9 6l2-2a6 6 0 0 1 9 9l-2 2M6 9l-2 2a6 6 0 0 0 9 9l2-2",
};
function glyph(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [name, value] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":1.85,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"})) svg.setAttribute(name, value);
  svg.classList.add("glyph");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", ICONS[key] || ICONS.folder);
  svg.append(path);
  return svg;
}

function fileType(name, mime = "") {
  const ext = extensionOf(name);
  if (mime.startsWith("image/") || /^(png|jpe?g|gif|webp|bmp|heic|heif|svg|avif|tiff?)$/.test(ext)) return ["image","purple"];
  if (/^(mp4|m4[av]|mkv|avi|mov|wav|mp3|flac|ogg|webm)$/.test(ext) || /^(video|audio)\//.test(mime)) return ["media","pink"];
  if (/^(zip|7z|rar|tar|gz|bz2|xz|tgz)$/.test(ext)) return ["archive","amber"];
  if (/^(csv|xlsx?|xlsm|ods|tsv)$/.test(ext)) return ["doc","green"];
  if (/^(pdf|pptx?|odp)$/.test(ext)) return ["doc","red"];
  if (/^(docx?|txt|rtf|odt|md|pages|epub)$/.test(ext) || mime.startsWith("text/")) return ["doc","blue"];
  return ["other","gray"];
}

function fileMark(name, mime) {
  const ext = extensionOf(name);
  const mark = make("span", "file-mark " + fileType(name, mime)[1]);
  mark.setAttribute("aria-hidden", "true");
  mark.append(make("b", "", ext === "—" ? "FILE" : ext.toUpperCase().slice(0,4)));
  return mark;
}

function nameParts(name) {
  const wrap = make("span","name-parts");
  const ix = name.lastIndexOf(".");
  const split = ix > 0 && name.length - ix <= 10 ? ix : name.length;
  wrap.append(make("span","name-stem",name.slice(0,split)),make("span","name-ext",name.slice(split)));
  wrap.title = name;
  return wrap;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uid() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatBytes(bytes, digits = 1) {
  let value = Number(bytes) || 0;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return Number(value.toFixed(unit === 0 ? 0 : digits)) + " " + units[unit];
}

function formatDate(value, withTime = true) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
}

function normalizeVersion(value = "0.0.0") {
  return String(value)
    .trim()
    .replace(/^v/i, "")
    .split(".")
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(left, right) {
  const a = normalizeVersion(left);
  const b = normalizeVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] > b[index]) return 1;
    if (a[index] < b[index]) return -1;
  }
  return 0;
}

function formatVersion(value = APP_VERSION) {
  return `V${String(value).replace(/^v/i, "")}`;
}

function formatCheckTime(value) {
  if (!value) return "尚未檢查";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "尚未檢查";
  return new Intl.DateTimeFormat("zh-TW", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function extensionOf(name = "") {
  const clean = String(name).trim();
  const index = clean.lastIndexOf(".");
  if (index <= 0 || index === clean.length - 1) return "—";
  return clean.slice(index + 1).toLowerCase();
}

function initials(name = "?") {
  const trimmed = String(name).trim();
  return trimmed ? [...trimmed][0].toUpperCase() : "?";
}

function normalizeGoogleClientId(value = "") {
  return String(value).trim();
}

function isValidGoogleClientId(value = "") {
  return /^\d+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(normalizeGoogleClientId(value));
}

function normalizeFolderInput(value = "") {
  return String(value).trim().normalize("NFC");
}

function extractFolderId(value = "") {
  const input = normalizeFolderInput(value);
  if (!input) return "";
  if (/^[a-z0-9_-]{10,200}$/i.test(input)) return input;
  try {
    const url = new URL(input);
    const pathMatch = url.pathname.match(/\/folders\/([a-z0-9_-]{10,200})/i);
    if (pathMatch) return pathMatch[1];
    const id = url.searchParams.get("id") || "";
    return /^[a-z0-9_-]{10,200}$/i.test(id) ? id : "";
  } catch {
    return "";
  }
}

function maskDriveId(value = "") {
  const id = String(value).trim();
  if (!id) return "";
  if (id.length <= 10) return `${id.slice(0, 3)}•••${id.slice(-2)}`;
  return `${id.slice(0, 6)}••••${id.slice(-4)}`;
}

function safeDriveFolderLink(value = "", folderId = "") {
  const candidate = String(value).trim();
  if (candidate) {
    try {
      const url = new URL(candidate);
      if (url.protocol === "https:" && url.hostname.toLowerCase() === "drive.google.com") return url.href;
    } catch {
      // Fall through to the verified folder ID.
    }
  }
  const id = String(folderId).trim();
  return /^[a-z0-9_-]{10,}$/i.test(id) ? `https://drive.google.com/drive/folders/${encodeURIComponent(id)}` : "";
}

function isFormTarget(target) {
  return Boolean(target?.closest?.("input, textarea, select, [contenteditable='true']"));
}

function normalizeRecord(raw, kind = "file") {
  const uploader = raw.uploader || {};
  const id = String(raw.id || raw.driveFileId || uid());
  const mimeType = raw.mimeType || "application/octet-stream";
  const normalizedKind = raw.kind || kind;
  return {
    id,
    name: raw.name || "未命名檔案",
    extension: raw.extension || raw.fileExtension || extensionOf(raw.name),
    mimeType,
    sizeBytes: Number(raw.sizeBytes ?? raw.size ?? 0),
    createdTime: raw.createdTime || raw.createdAt || new Date().toISOString(),
    modifiedTime: raw.modifiedTime || raw.modifiedAt || raw.createdTime || new Date().toISOString(),
    kind: normalizedKind,
    uploader: {
      type: uploader.type || raw.uploaderType || "google",
      displayName: uploader.displayName || raw.uploaderName || raw.uploaderLabel || "Google 使用者",
      ipLabel: uploader.ipLabel || raw.uploaderIp || "—",
    },
    permissions: {
      canRename: Boolean(raw.permissions?.canRename ?? raw.canRename),
      canDelete: Boolean(raw.permissions?.canDelete ?? raw.canDelete),
      canDownload: raw.permissions?.canDownload !== false,
      canCopy: raw.permissions?.canCopy !== false,
    },
    contentUrl: raw.contentUrl || raw.webViewLink || "",
    thumbnailUrl: raw.thumbnailUrl || "",
    webViewLink: raw.webViewLink || raw.contentUrl || "",
    driveId: raw.driveId || "",
  };
}

function directSettings() {
  const raw = readLocalJson(DIRECT_SETTINGS_KEY, {});
  return {
    googleClientId: normalizeGoogleClientId(raw.GOOGLE_CLIENT_ID || CONFIG.GOOGLE_CLIENT_ID),
    folderInput: normalizeFolderInput(raw.FOLDER_INPUT || raw.DRIVE_FOLDER_ID || CONFIG.DRIVE_FOLDER_ID),
    folderId: String(raw.DRIVE_FOLDER_ID ?? CONFIG.DRIVE_FOLDER_ID ?? "").trim(),
    folderName: String(raw.DRIVE_FOLDER_NAME ?? CONFIG.DRIVE_FOLDER_NAME ?? "").trim(),
  };
}

function saveDirectSettings(values = {}) {
  const current = directSettings();
  const next = {
    GOOGLE_CLIENT_ID: normalizeGoogleClientId(values.googleClientId ?? current.googleClientId),
    FOLDER_INPUT: normalizeFolderInput(values.folderInput ?? current.folderInput),
    DRIVE_FOLDER_ID: String(values.folderId ?? current.folderId).trim(),
    DRIVE_FOLDER_NAME: String(values.folderName ?? current.folderName).trim(),
  };
  localStorage.setItem(DIRECT_SETTINGS_KEY, JSON.stringify(next));
  return next;
}

function currentFolderId() {
  return String(state?.adminSettings?.folderId || directSettings().folderId || "").trim();
}

// Google session lifecycle. Only an opaque session ID and a non-exportable
// device key persist for renewal. Google refresh tokens never reach this app.
const DEVICE_KEY = "drivedock_device_v1";
const AUTO_KEY = "drivedock_auto_login";
const BLOCK_KEY = "drivedock_signed_out";
const service = (() => {
  try {
    const url = new URL(baseConfig.AUTH_SERVICE);
    if (url.protocol === "https:" && url.pathname === "/" && !url.username && !url.password) return url.origin;
  } catch { /* Static installation */ }
  return "";
})();
let generation = 0, renewal = null, renewalTimer = 0, restoring = false, lastRenewError = "";
const autoLogin = () => localStorage.getItem(AUTO_KEY) !== "false";
const autoAllowed = () => autoLogin() && !localStorage.getItem(BLOCK_KEY);
const validHandle = value => /^[a-f0-9]{64}$/.test(value);
function deviceRecord() {
  const entry = readLocalJson(DEVICE_KEY,null);
  if (!service || entry?.origin !== service || entry.clientId !== state.googleClientId ||
      !state.user?.id || entry.sub !== state.user.id || !validHandle(entry.handle)) return null;
  return entry;
}

function keyStore(operation, key, value) {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open("drivedock-login",1);
    open.onupgradeneeded = ()=>open.result.createObjectStore("keys");
    open.onerror = () => reject(open.error);
    open.onsuccess = ()=>{
      const db = open.result;
      const tx = db.transaction("keys",operation==="get" ? "readonly" : "readwrite");
      const table = tx.objectStore("keys");
      const req = operation === "put" ? table.put(value,key) : table[operation](key);
      tx.oncomplete = ()=>{ db.close(); resolve(req.result); };
      tx.onabort = ()=>{ db.close(); reject(tx.error); };
    };
  });
}
async function postAuth(path, body) {
  const res = await fetch(service + "/" + path,{
    method:"POST", credentials:"omit", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json","X-DriveDock":"1"},body:JSON.stringify(body)
  });
  const payload = await res.json().catch(()=>({}));
  if (!res.ok) throw makeApiError(payload.error || "連線失敗",res.status);
  return payload;
}
async function signedRequest(device,path) {
  const key = await keyStore("get",device.handle);
  if (!key) throw makeApiError("找不到此裝置的登入資料",401);
  const time = Date.now(), nonce = crypto.randomUUID();
  const bytes = new TextEncoder().encode([service,path,device.handle,time,nonce].join("\n"));
  const proof = await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,bytes);
  const signature = btoa(String.fromCharCode(...new Uint8Array(proof)));
  return postAuth(path,{handle:device.handle, time, nonce, signature});
}
function discardDevice(notify=true) {
  const record = readLocalJson(DEVICE_KEY,null);
  localStorage.removeItem(DEVICE_KEY);
  if (!record || !validHandle(record.handle)) return;
  void (async ()=>{
    try {
      if (notify && service && record.origin === service) await signedRequest(record,"logout");
    } catch { /* Deleting the device key is sufficient to stop local sign-in offline. */ }
    finally { await keyStore("delete",record.handle).catch(()=>{}); }
  })();
}
function stopAutoSession() {
  generation++;
  clearTimeout(renewalTimer);
  restoring = false;
  lastRenewError = "";
  discardDevice();
  localStorage.setItem(BLOCK_KEY,"1");
  try { if (oneTapTried) globalThis.google?.accounts?.id?.disableAutoSelect?.(); } catch { /* Local sign-out still applies. */ }
}
async function exchangeDeviceCode(response,clientId,epoch) {
  if (!response.code) throw new Error("Google 未授予存取權");
  const pair = await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
  const publicKey = await crypto.subtle.exportKey("jwk",pair.publicKey);
  const result = await postAuth("exchange",{clientId,code:response.code,publicKey});
  if (epoch !== generation) return;
  if (result.handle && validHandle(result.handle)) {
    await keyStore("put",result.handle,pair.privateKey);
    if (epoch !== generation) { await keyStore("delete",result.handle); return; }
  }
  return result;
}

function scheduleRenewal() {
  clearTimeout(renewalTimer);
  if (!autoAllowed() || !deviceRecord() || !state.tokenExpiresAt || document.hidden || lastRenewError) return;
  const delay = Math.max(10000,state.tokenExpiresAt-Date.now()-90000);
  renewalTimer = setTimeout(()=>{ if (!document.hidden && navigator.onLine) void restoreDevice(true); },delay);
}
function renderLoginStatus() {
  $("#auto-login").checked = autoLogin();
  $("#auto-login").disabled = !!(state.authRequestInFlight || restoring);
  const remembered = !!deviceRecord();
  $("#enable-device").hidden = !service || !autoLogin() || remembered || !hasDriveSession();
  $("#enable-device").disabled = state.authRequestInFlight || restoring || !navigator.onLine;
  $("#login-status").textContent = !autoLogin() ? "關閉後，下次開啟需重新登入。" :
    restoring ? "正在恢復 Google Drive 連線…" : lastRenewError ? lastRenewError :
    !autoAllowed() ? "已登出。手動登入後才會恢復自動登入。" :
    remembered ? "此裝置已啟用自動續期。" :
    service && hasDriveSession() ? "目前僅沿用有效授權。請在下方啟用自動續期。" :
    service ? "首次授權後，開啟時自動恢復 Drive 連線。" : "會沿用有效授權。此網站未設定續期服務，到期後需點一下登入。";
}

async function restoreDevice(force=false) {
  if (renewal) return renewal;
  const record = deviceRecord();
  if (!autoAllowed() || !record || !navigator.onLine || state.authRequestInFlight) return false;
  if (!force && hasDriveSession() && state.tokenExpiresAt > Date.now()+90000) return true;
  const epoch = generation;
  const current = () => generation === epoch && autoAllowed() && deviceRecord()?.handle === record.handle;
  restoring = true;
  lastRenewError = "";
  renderLoginStatus();
  if (!hasDriveSession()) {
    setSyncStatus("正在自動登入");
    $("#shelf-action").disabled = true;
    $("#shelf-title").textContent = "正在恢復連線…";
  }
  renewal = (async()=>{
    try {
      const result = await signedRequest(record,"session");
      if (!current()) return false;
      if (!result.access_token || result.sub !== record.sub || !(result.expires_in > 15)) throw makeApiError("帳戶不符",401);
      state.accessToken = result.access_token;
      state.tokenExpiresAt = Date.now() + result.expires_in * 1000;
      state.canManage = true;
      state.authNeedsReconnect = false;
      state.googleSetupFeedback = null;
      persistAuthSession();
      scheduleRenewal();
      return true;
    } catch (err) {
      if (!current()) return false;
      if (err.status === 401 || err.status === 403) {
        discardDevice(false);
        expireDriveAuthorization();
        lastRenewError = "自動登入已失效，請重新授權。";
      } else {
        lastRenewError = "暫時無法連線，稍後會自動重試。";
        clearTimeout(renewalTimer);
        renewalTimer = setTimeout(()=>{ if (!document.hidden) void resumeApp(true); },60000);
      }
      return false;
    } finally {
      renewal = null;
      restoring = false;
      $("#shelf-action").disabled = false;
      renderAccount();
      updateOnlineStatus();
      renderFileSurface();
      renderLoginStatus();
    }
  })();
  return renewal;
}

async function resumeApp(force=false) {
  if (!state.booted || document.hidden || !navigator.onLine || state.authRequestInFlight) return;
  const wasConnected = hasDriveSession();
  if (autoAllowed() && deviceRecord()) await restoreDevice();
  if (hasDriveSession()) scheduleRenewal();
  else {
    if (state.accessToken) expireDriveAuthorization();
    renderFileSurface();
    return;
  }
  if ((!wasConnected || force) && !state.loading[state.route]) void loadCurrent(true);
  else foregroundRefresh();
}

// A verified One Tap credential is profile-only. Never send it to Drive.
let oneTapTried = false;
function jwtBytes(part) {
  return Uint8Array.from(atob(part.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
}
async function tryProfileLogin() {
  const id = globalThis.google?.accounts?.id;
  const clientId = state.googleClientId;
  const allowed = () => state.booted && !lastRenewError && !hasDriveSession() && !deviceRecord() && autoAllowed() &&
    !state.authRequestInFlight && !document.hidden && navigator.onLine && clientId === state.googleClientId;
  if (oneTapTried || !allowed() || !id || !isValidGoogleClientId(clientId) || !directSettings().folderInput ||
      !state.user?.id || state.route === "settings" || !matchMedia("(pointer: coarse), (max-width: 820px)").matches) return;
  oneTapTried = true;
  const nonce = crypto.randomUUID(), epoch = generation, sub = state.user.id;
  try {
    id.initialize({client_id:clientId, auto_select:true, nonce, login_hint:sub, cancel_on_tap_outside:true,
      callback: async ({credential})=>{
        try {
          if (epoch !== generation || !allowed()) return;
          const parts = credential.split(".");
          if (parts.length !== 3) return;
          const decode = part=>JSON.parse(new TextDecoder().decode(jwtBytes(part)));
          const header = decode(parts[0]);
          if (header.alg !== "RS256" || !header.kid) return;
          const res = await fetch("https://www.googleapis.com/oauth2/v3/certs",{signal:AbortSignal.timeout(7000)});
          const jwk = (await res.json()).keys.find(k=>k.kid===header.kid && k.kty==="RSA" && k.use==="sig");
          if (!jwk) return;
          const alg = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
          const key = await crypto.subtle.importKey("jwk",jwk,alg,false,["verify"]);
          const message = new TextEncoder().encode(parts[0]+"."+parts[1]);
          if (!await crypto.subtle.verify(alg,key,jwtBytes(parts[2]),message)) return;
          const profile = decode(parts[1]);
          if (profile.aud !== clientId || profile.sub !== sub || profile.nonce !== nonce ||
              !["accounts.google.com","https://accounts.google.com"].includes(profile.iss) ||
              !(profile.exp*1000 > Date.now()) || epoch !== generation || !allowed()) return;
          state.user = {id:sub,name:profile.name||profile.email,email:profile.email||"",picture:profile.picture||""};
          state.profileOnly = true;
          renderAccount();
          renderFileSurface();
          setSyncStatus("帳戶已確認，待連接 Drive");
        } catch { /* Leave the user-initiated Drive button available. */ }
      }
    });
    id.prompt();
  } catch { /* One Tap is optional, in particular for iOS standalone apps. */ }
}

function hasDriveSession() {
  return Boolean(state?.accessToken && Date.now() < Number(state.tokenExpiresAt || 0) - AUTH_VALIDITY_SKEW_MS);
}

function readPersistedAuth() {
  const raw = readLocalJson(AUTH_SESSION_KEY, null);
  if (!raw || typeof raw !== "object") return null;
  const user = raw.user && typeof raw.user === "object" ? {
    id: String(raw.user.id || ""),
    name: String(raw.user.name || raw.user.email || "Google 使用者"),
    email: String(raw.user.email || ""),
    picture: String(raw.user.picture || ""),
  } : null;
  if (!user?.name && !user?.email) return null;
  return {
    accessToken: String(raw.accessToken || ""),
    tokenExpiresAt: Number(raw.tokenExpiresAt || 0),
    clientId: normalizeGoogleClientId(raw.clientId || ""),
    user,
  };
}

function persistAuthSession() {
  if (!state.user) return;
  if (!autoLogin()) return;
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({
    accessToken: deviceRecord() ? "" : state.accessToken || "",
    tokenExpiresAt: Number(state.tokenExpiresAt || 0),
    clientId: state.googleClientId || state.tokenClientId || "",
    user: state.user,
  }));
  localStorage.setItem("drivedock_profile_hint", JSON.stringify(state.user));
}

function expireDriveAuthorization({ preserveAccount = true } = {}) {
  state.accessToken = "";
  state.tokenExpiresAt = 0;
  state.canManage = false;
  state.authNeedsReconnect = Boolean(preserveAccount && state.user);
  state.googleSetupFeedback = null;
  if (preserveAccount && state.user) persistAuthSession();
  else localStorage.removeItem(AUTH_SESSION_KEY);
  setSyncStatus("請重新登入 Google","checking");
  renderAccount();
  renderSettings();
}

function clearPersistedAuth() {
  localStorage.removeItem(AUTH_SESSION_KEY);
  localStorage.removeItem("drivedock_profile_hint");
  localStorage.removeItem("drivedock_oauth_granted");
}

function makeApiError(message, status = 400, code = "DRIVE_ERROR", retryable = false) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.retryable = retryable;
  return error;
}

async function parseGoogleError(response) {
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON Google errors are handled by the status fallback.
  }
  const message = payload?.error?.message || payload?.error_description || `Google API 回應 ${response.status}`;
  return makeApiError(message, response.status, payload?.error?.status || `HTTP_${response.status}`, response.status >= 500 || response.status === 429);
}

async function driveFetch(pathOrUrl, options = {}) {
  if (!hasDriveSession() && deviceRecord()) await restoreDevice();
  if (!hasDriveSession()) throw makeApiError("Google 授權已失效，請重新登入", 401, "AUTH_REQUIRED");
  const raw = Boolean(options.raw);
  const url = /^https?:\/\//i.test(String(pathOrUrl))
    ? String(pathOrUrl)
    : `${DRIVE_API_BASE}/${String(pathOrUrl).replace(/^\//, "")}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${state.accessToken}`);
  if (options.body && !(options.body instanceof Blob) && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json; charset=UTF-8");
  }
  const token = state.accessToken;
  const method = options.method || "GET";
  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (options.signal?.aborted) cancel();
  options.signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 45000);
  let response;
  try {
    for (let attempt = 0;; attempt++) {
      try {
        response = await fetch(url, { method, headers, body: options.body, cache: options.cache || "no-store", signal: abort.signal });
        if (method !== "GET" || attempt >= 2 || !(response.status >= 500 || response.status === 429)) break;
        await response.body?.cancel();
      } catch (error) {
        if (method !== "GET" || attempt >= 2 || !navigator.onLine || abort.signal.aborted) throw error;
      }
      await wait(400 * 2 ** attempt);
    }
  } catch (error) {
    if (abort.signal.aborted && !options.signal?.aborted) throw new Error("連線逾時，請重試");
    throw error;
  } finally {
    clearTimeout(timer);
    // A raw response can still be reading its body; let the caller abort the stream.
    if (!raw) options.signal?.removeEventListener("abort", cancel);
  }
  if (!response.ok) {
    const error = await parseGoogleError(response);
    if (response.status === 401 && token === state.accessToken) {
      if (!options.renewed && deviceRecord() && await restoreDevice(true)) {
        return driveFetch(pathOrUrl,{...options,renewed:true});
      }
      if (token === state.accessToken) expireDriveAuthorization({ preserveAccount:true });
    } else if (response.status === 401 && !options.renewed && hasDriveSession()) {
      return driveFetch(pathOrUrl,{...options,renewed:true});
    }
    throw error;
  }
  if (raw) return response;
  if (response.status === 204) return {};
  const type = response.headers.get("content-type") || "";
  return type.includes("application/json") ? response.json() : response.text();
}

function zipTimestamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function zipUi(kind) {
  const isPhoto = kind === "photos";
  return {
    button: $(isPhoto ? "#zip-photos" : "#zip-files"),
    count: $(isPhoto ? "#zip-photo-count" : "#zip-file-count"),
    panel: $(isPhoto ? "#photo-zip-status" : "#file-zip-status"),
    title: $(isPhoto ? "#photo-zip-title" : "#file-zip-title"),
    detail: $(isPhoto ? "#photo-zip-detail" : "#file-zip-detail"),
    progress: $(isPhoto ? "#photo-zip-progress" : "#file-zip-progress"),
  };
}

function updateZipControls(kind) {
  const isPhoto = kind === "photos";
  const selected = isPhoto ? state.selectedPhotos : state.selectedFiles;
  const busy = state.zipBusy[kind];
  const ui = zipUi(kind);
  if (!ui.button) return;
  ui.count.textContent = String(selected.size);
  ui.button.disabled = selected.size === 0 || busy || !navigator.onLine || state.trashBusy;
  ui.button.classList.toggle("is-ready", selected.size > 0 && !busy && navigator.onLine && hasDriveSession());
  ui.button.setAttribute("aria-busy", busy ? "true" : "false");
  ui.button.firstChild.textContent = busy ? "打包中 " : "打包 ZIP ";
}

function setZipStatus(kind, { visible = true, title = "準備 ZIP", detail = "", value = 0, max = 100, stateName = "working" } = {}) {
  const ui = zipUi(kind);
  if (!ui.panel) return;
  ui.panel.hidden = !visible;
  ui.panel.dataset.state = stateName;
  ui.title.textContent = title;
  ui.detail.textContent = detail;
  ui.progress.max = max || 100;
  ui.progress.value = Math.min(ui.progress.max, Math.max(0, value || 0));
}

async function packageSelectedAsZip(kind) {
  const isPhoto = kind === "photos";
  const selected = isPhoto ? state.selectedPhotos : state.selectedFiles;
  const records = (isPhoto ? state.photos : state.files).filter((item) => selected.has(item.id));
  if (!records.length || state.zipBusy[kind]) return;
  if (!hasDriveSession()) return connectThen("zip", () => packageSelectedAsZip(kind));
  if (!navigator.onLine) {
    showToast("目前離線，無法下載並建立 ZIP", "error");
    return;
  }

  const estimatedBytes = records.reduce((total, item) => total + Number(item.sizeBytes || 0), 0);
  if (estimatedBytes > 700 * 1024 * 1024) {
    const proceed = confirm(`已選內容約 ${formatBytes(estimatedBytes)}。手機瀏覽器建立大型 ZIP 會使用較多記憶體，仍要繼續嗎？`);
    if (!proceed) return;
  }

  state.zipBusy[kind] = true;
  updateZipControls(kind);
  const builder = new ZipStoreBuilder();
  const failed = [];
  let completed = 0;
  let packedBytes = 0;
  setSyncStatus("建立 ZIP 中");
  setZipStatus(kind, {
    title: isPhoto ? "正在打包相片" : "正在打包檔案",
    detail: `準備下載 ${records.length} 個項目`,
    value: 0,
    max: records.length,
  });

  try {
    for (let index = 0; index < records.length; index += 1) {
      const item = records[index];
      setZipStatus(kind, {
        title: isPhoto ? "正在打包相片" : "正在打包檔案",
        detail: `下載 ${index + 1}/${records.length}：${item.name}`,
        value: index,
        max: records.length,
      });
      try {
        if (!item.permissions.canDownload) throw new Error("沒有下載權限");
        const blob = await fetchDriveBlob(item.id);
        await builder.add(item.name || `item-${index + 1}`, blob, new Date(item.createdTime || Date.now()));
        completed += 1;
        packedBytes += blob.size;
      } catch (error) {
        failed.push({ item, error });
      }
      setZipStatus(kind, {
        title: isPhoto ? "正在打包相片" : "正在打包檔案",
        detail: `已處理 ${index + 1}/${records.length}，成功 ${completed} 個`,
        value: index + 1,
        max: records.length,
      });
    }

    if (!completed) throw new Error(failed[0]?.error?.message || "選取項目皆無法下載");
    setZipStatus(kind, {
      title: "正在建立 ZIP 檔案",
      detail: `共 ${completed} 個項目，${formatBytes(packedBytes)}`,
      value: records.length,
      max: records.length,
    });
    const zipBlob = builder.finalize();
    const filename = `${isPhoto ? "DriveDock-Photos" : "DriveDock-Files"}-${zipTimestamp()}.zip`;
    triggerBlobDownload(zipBlob, filename);

    const unsuccessful = new Set(failed.map(entry=>entry.item.id));
    for (const item of records) if (!unsuccessful.has(item.id)) selected.delete(item.id);
    if (isPhoto) renderPhotos();
    else {
      if (!selected.size) clearFileSelection();
      renderFiles();
    }
    setZipStatus(kind, {
      title: "ZIP 已建立",
      detail: failed.length ? `成功 ${completed} 個，失敗 ${failed.length} 個；ZIP 已開始下載` : `${completed} 個項目已開始下載`,
      value: records.length,
      max: records.length,
      stateName: failed.length ? "warning" : "success",
    });
    showToast(failed.length ? `ZIP 已建立；${failed.length} 個項目無法加入` : `ZIP 已建立：${filename}`, failed.length ? "error" : "success");
    setSyncStatus("Drive 已同步", "online");
    setTimeout(() => setZipStatus(kind, { visible: false }), 12000);
  } catch (error) {
    setZipStatus(kind, {
      title: "ZIP 建立失敗",
      detail: error.message || "未知錯誤",
      value: 0,
      max: 100,
      stateName: "error",
    });
    showToast(`打包 ZIP 失敗：${error.message}`, "error");
    setSyncStatus("ZIP 建立失敗", "offline");
  } finally {
    state.zipBusy[kind] = false;
    if (!isPhoto) syncSelection(); else updateZipControls(kind);
  }
}

function driveQueryValue(value = "") {
  return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function managedQuery(entity, status = "ready") {
  const folderId = currentFolderId();
  if (!folderId) throw makeApiError("尚未設定 Google Drive Folder ID", 412, "FOLDER_REQUIRED");
  return [
    `'${driveQueryValue(folderId)}' in parents`,
    "trashed=false",
    `appProperties has { key='appId' and value='${APP_ID}' }`,
    `appProperties has { key='entity' and value='${driveQueryValue(entity)}' }`,
    ...(status ? [`appProperties has { key='status' and value='${driveQueryValue(status)}' }`] : []),
  ].join(" and ");
}

function driveUploader(file) {
  const properties = file.appProperties || {};
  const fallback = file.lastModifyingUser?.displayName || file.owners?.[0]?.displayName || state.user?.name || "Google 使用者";
  return {
    type: "google",
    displayName: properties.uploaderLabel || fallback,
    ipLabel: "",
  };
}

function publicDriveRecord(file, kind = "file") {
  const capabilities = file.capabilities || {};
  const entity = file.appProperties?.entity || kind;
  return normalizeRecord({
    ...file,
    kind: entity,
    sizeBytes: Number(file.size || 0),
    uploader: driveUploader(file),
    permissions: {
      canRename: Boolean(capabilities.canRename ?? capabilities.canEdit),
      canDelete: Boolean(capabilities.canTrash ?? capabilities.canEdit),
      canDownload: capabilities.canDownload !== false,
      canCopy: capabilities.canDownload !== false && String(file.mimeType || "").startsWith("image/"),
    },
    contentUrl: file.webViewLink || "",
    thumbnailUrl: file.thumbnailLink || "",
    webViewLink: file.webViewLink || "",
  }, entity);
}

async function getDriveMetadata(fileId, fields = DRIVE_FILE_FIELDS) {
  const query = new URLSearchParams({ fields, supportsAllDrives: "true" });
  return driveFetch(`files/${encodeURIComponent(fileId)}?${query}`);
}

async function patchDriveMetadata(fileId, requestBody, fields = DRIVE_FILE_FIELDS) {
  const query = new URLSearchParams({ fields, supportsAllDrives: "true" });
  return driveFetch(`files/${encodeURIComponent(fileId)}?${query}`, {
    method: "PATCH",
    body: JSON.stringify(requestBody),
  });
}

async function listManagedFiles(entity, { pageSize = 100, pageToken = "", status = "ready" } = {}) {
  const query = new URLSearchParams({
    q: managedQuery(entity, status),
    pageSize: String(Math.min(1000, Math.max(1, Number(pageSize) || 100))),
    fields: `nextPageToken,files(${DRIVE_FILE_FIELDS})`,
    orderBy: "createdTime desc",
    spaces: "drive",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  if (pageToken) query.set("pageToken", pageToken);
  return driveFetch(`files?${query}`);
}

async function fetchDriveBlob(fileId) {
  const query = new URLSearchParams({ alt: "media", supportsAllDrives: "true" });
  const response = await driveFetch(`files/${encodeURIComponent(fileId)}?${query}`, { raw: true });
  return response.blob();
}

function safeDownloadName(value = "download") {
  const clean = String(value || "download")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f\/\\:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "download";
  const ext = clean.match(/\.[a-z0-9]{1,12}$/i)?.[0] || "";
  const stem = [...clean.slice(0, clean.length - ext.length)];
  const encoder = new TextEncoder();
  while (stem.length > 1 && encoder.encode(stem.join("") + ext).length > 235) stem.pop();
  return stem.join("") + ext;
}

function triggerBlobDownload(blob, filename) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error("下載內容為空白");
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = safeDownloadName(filename);
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // iOS PWA 可能在點擊後才建立預覽，延後釋放可避免 Blob URL 過早失效。
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

// A single visible transfer keeps large blobs bounded on mobile.
let transfer = null;
let transferTimer;
function clearTransfer() {
  clearTimeout(transferTimer);
  if (transfer?.controller) {
    transfer.controller.abort();
    state.downloadingIds.delete(transfer.item.id);
  }
  if (transfer?.url) {
    const url = transfer.url;
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  if (state.pendingAction?.type === "download") state.pendingAction = null;
  transfer = null;
  $("#save-download").removeAttribute("href");
  $("#download-card").hidden = true;
}

function showTransfer(item, label, phase) {
  $("#download-card").hidden = false;
  $("#download-name").textContent = item.name || "檔案";
  $("#download-status").textContent = label;
  $("#download-progress").hidden = phase !== "working";
  $("#download-retry").hidden = !["error", "auth"].includes(phase);
  $("#download-retry").textContent = phase === "auth" ? "登入" : "重試";
  $("#save-download").hidden = phase !== "done";
  $("#close-download").setAttribute("aria-label", phase === "working" ? "取消下載" : "關閉下載通知");
}

async function downloadDriveItem(item, button = null) {
  if (!item?.id) return showToast("找不到檔案", "error");
  if (item.permissions?.canDownload === false) return showToast("此檔案未開放下載", "error");
  if (transfer?.working) {
    if (transfer.item.id !== item.id) showToast("正在下載其他檔案，多個檔案可選取後打包 ZIP");
    return;
  }
  clearTransfer();
  const job = transfer = { item, controller: new AbortController(), working: false };
  if (!navigator.onLine) return showTransfer(item, "目前離線，恢復網路後可重試", "error");
  if (!hasDriveSession()) {
    showTransfer(item, "登入後繼續下載", "auth");
    return connectThen("download", () => downloadDriveItem(item));
  }
  job.working = true;
  state.downloadingIds.add(item.id);
  button?.setAttribute("aria-busy","true");
  const progress = $("#download-progress");
  progress.removeAttribute("value");
  showTransfer(item, "正在準備下載…", "working");
  let stall, monitor;
  const watchdog = () => {
    clearTimeout(stall);
    stall = setTimeout(() => { job.timedOut = true; job.controller.abort(); }, monitor ? 60000 : 600000);
  };
  try {
    const endpoint = "files/" + encodeURIComponent(item.id) + "?alt=media&supportsAllDrives=true";
    const response = await driveFetch(endpoint, { raw: true, signal: job.controller.signal });
    const expected = Number(response.headers.get("content-length")) || Number(item.sizeBytes) || 0;
    // Let the browser spool a stream to a Blob. Avoid retaining an additional
    // array of all chunks in the JS heap, especially on phones.
    let bytes = 0, lastPaint = -100;
    monitor = typeof TransformStream === "function" && response.body?.pipeThrough;
    watchdog();
    const source = monitor ? new Response(response.body.pipeThrough(new TransformStream({
      transform(chunk, target) {
        target.enqueue(chunk);
        if (job !== transfer) return;
        bytes += chunk.byteLength;
        watchdog();
        if (performance.now() - lastPaint < 100) return;
        lastPaint = performance.now();
        if (expected) progress.value = Math.min(99, bytes * 100 / expected);
        $("#download-status").textContent = formatBytes(bytes) + (expected ? " / " + formatBytes(expected) : "");
      }
    }))) : response;
    const blob = (await source.blob()).slice(0, undefined, "application/octet-stream");
    if (job !== transfer) return;
    const length = Number(response.headers.get("content-length"));
    if (!blob.size || response.status === 206 || (length && !response.headers.get("content-encoding") && blob.size !== length)) throw new Error("檔案不完整，請重試");
    const link = $("#save-download");
    job.url = URL.createObjectURL(blob);
    link.href = job.url;
    link.download = safeDownloadName(item.name);
    link.rel = "noopener";
    showTransfer(item, "已送出下載，未出現提示可再儲存", "done");
    link.click();
    transferTimer = setTimeout(clearTransfer, 20000);
  } catch (error) {
    if (job !== transfer) return;
    const message = job.timedOut ? "下載逾時" : error.status === 401 ? "授權過期，登入後繼續下載" :
      error.status === 403 ? "此帳戶無下載權限，或已達下載上限" : error.status === 404 ? "檔案已移除或無權存取" :
      !navigator.onLine ? "網路中斷，請重新連線" : error.message || "無法下載";
    showTransfer(item, message, error.status === 401 ? "auth" : "error");
  } finally {
    clearTimeout(stall);
    job.working = false;
    if (transfer === job || transfer?.item.id !== item.id) state.downloadingIds.delete(item.id);
    button?.removeAttribute("aria-busy");
  }
}

async function resolveDriveFolder(folderInput) {
  const input = normalizeFolderInput(folderInput);
  if (!input) throw makeApiError("請輸入 Google Drive Folder ID、網址或資料夾名稱", 400, "FOLDER_REQUIRED");
  const explicitId = extractFolderId(input);
  if (explicitId) {
    const folder = await getDriveMetadata(explicitId, "id,name,mimeType,webViewLink,driveId,capabilities(canAddChildren,canEdit)");
    if (folder.mimeType !== "application/vnd.google-apps.folder") {
      throw makeApiError("指定的 ID 不是 Google Drive 資料夾", 422, "NOT_A_FOLDER");
    }
    if (folder.capabilities?.canAddChildren === false && folder.capabilities?.canEdit === false) {
      throw makeApiError("目前帳戶沒有在此資料夾新增檔案的權限", 403, "FOLDER_WRITE_FORBIDDEN");
    }
    return folder;
  }

  if (/[\p{Cc}\\/]/u.test(input) || input.length > 200) {
    throw makeApiError("資料夾名稱格式不正確", 400, "INVALID_FOLDER_NAME");
  }
  const q = [
    "mimeType='application/vnd.google-apps.folder'",
    `name='${driveQueryValue(input)}'`,
    "trashed=false",
  ].join(" and ");
  const search = new URLSearchParams({
    q,
    pageSize: "20",
    fields: "files(id,name,mimeType,webViewLink,driveId,capabilities(canAddChildren,canEdit))",
    spaces: "drive",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });
  const result = await driveFetch(`files?${search}`);
  const folders = result.files || [];
  if (folders.length > 1) throw makeApiError("找到多個同名資料夾，請改貼資料夾網址或 Folder ID", 409, "AMBIGUOUS_FOLDER");
  if (folders.length === 1) return folders[0];

  const createQuery = new URLSearchParams({ fields: "id,name,mimeType,webViewLink,driveId", supportsAllDrives: "true" });
  return driveFetch(`files?${createQuery}`, {
    method: "POST",
    body: JSON.stringify({
      name: input,
      mimeType: "application/vnd.google-apps.folder",
      appProperties: { appId: APP_ID, entity: "storageFolder", schema: "1" },
    }),
  });
}

function uploaderProperties() {
  const label = String(state.user?.name || state.user?.email || "Google 使用者").slice(0, 80);
  const key = String(state.user?.id || state.user?.email || "google-user").slice(0, 100);
  return {
    uploaderKind: "google",
    uploaderKey: key,
    uploaderLabel: label,
    guestIpMask: "",
  };
}

const uploadSessions = new Map();

async function createResumableSession(payload) {
  const folderId = currentFolderId();
  if (!folderId) throw makeApiError("請先設定 Google Drive Folder ID", 412, "FOLDER_REQUIRED");
  const entity = String(payload.kind || "file");
  if (!["file", "photo", "noteAttachment"].includes(entity)) throw makeApiError("不支援的檔案分類", 400, "INVALID_FILE_KIND");
  const sizeBytes = Number(payload.sizeBytes || 0);
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) throw makeApiError("檔案大小必須大於 0", 400, "INVALID_FILE_SIZE");
  if (sizeBytes > CONFIG.MAX_FILE_BYTES) throw makeApiError("單一檔案不得超過 500 MB", 413, "FILE_TOO_LARGE");
  const mimeType = String(payload.mimeType || "application/octet-stream").slice(0, 100);
  if (entity === "photo" && !PHOTO_MIME_TYPES.has(mimeType.toLowerCase())) {
    throw makeApiError("相片圖庫只接受圖片檔案", 415, "UNSUPPORTED_MEDIA_TYPE");
  }
  const generated = await driveFetch("files/generateIds?count=1&space=drive&type=files");
  const fileId = generated.ids?.[0];
  if (!fileId) throw makeApiError("Google Drive 未產生檔案 ID", 502, "GENERATE_ID_FAILED", true);
  const uploadId = uid();
  const noteId = entity === "noteAttachment" ? String(payload.noteId || "").slice(0, 80) : "";
  const appProperties = {
    appId: APP_ID,
    schema: "1",
    entity,
    status: "pending",
    uploadId,
    expectedBytes: String(sizeBytes),
    ...uploaderProperties(),
    ...(noteId ? { noteId } : {}),
  };
  const metadata = {
    id: fileId,
    name: String(payload.name || "未命名檔案").slice(0, 200),
    parents: [folderId],
    mimeType,
    appProperties,
  };
  const query = new URLSearchParams({ uploadType: "resumable", supportsAllDrives: "true", fields: DRIVE_FILE_FIELDS });
  const response = await fetch(`${DRIVE_UPLOAD_BASE}/files?${query}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${state.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": mimeType,
      "X-Upload-Content-Length": String(sizeBytes),
    },
    body: JSON.stringify(metadata),
  });
  if (response.status === 401) expireDriveAuthorization();
  if (!response.ok) throw await parseGoogleError(response);
  const uploadUrl = response.headers.get("location");
  if (!uploadUrl || new URL(uploadUrl).origin !== new URL(DRIVE_UPLOAD_BASE).origin) throw makeApiError("Google Drive 未回傳可續傳網址", 502, "UPLOAD_LOCATION_MISSING", true);
  uploadSessions.set(uploadId, { fileId, appProperties, entity });
  return {
    uploadId,
    fileId,
    uploadUrl,
    chunkSizeBytes: CONFIG.UPLOAD_CHUNK_BYTES,
    finalizeToken: uploadId,
  };
}

async function finalizeResumableSession(uploadId) {
  const session = uploadSessions.get(uploadId);
  if (!session) throw makeApiError("找不到上傳工作，請重新上傳", 404, "UPLOAD_SESSION_NOT_FOUND");
  const metadata = await getDriveMetadata(session.fileId);
  if (Number(metadata.size) !== Number(session.appProperties.expectedBytes) ||
      metadata.appProperties?.uploadId !== uploadId || metadata.trashed) throw new Error("上傳內容未確認，請重試");
  const appProperties = { ...metadata.appProperties, status: "ready" };
  const updated = await patchDriveMetadata(session.fileId, { appProperties });
  uploadSessions.delete(uploadId);
  return publicDriveRecord(updated, session.entity);
}

function makeMultipartBody(metadata, mediaBlob) {
  const boundary = `drivedock_${uid().replace(/[^a-z0-9]/gi, "")}`;
  const opening = [
    `--${boundary}\r\n`,
    "Content-Type: application/json; charset=UTF-8\r\n\r\n",
    JSON.stringify(metadata),
    `\r\n--${boundary}\r\n`,
    `Content-Type: ${mediaBlob.type || "application/octet-stream"}\r\n\r\n`,
  ].join("");
  const closing = `\r\n--${boundary}--`;
  return { boundary, body: new Blob([opening, mediaBlob, closing]) };
}

async function multipartCreate(metadata, mediaBlob) {
  const { boundary, body } = makeMultipartBody(metadata, mediaBlob);
  const query = new URLSearchParams({ uploadType: "multipart", supportsAllDrives: "true", fields: DRIVE_FILE_FIELDS });
  return driveFetch(`${DRIVE_UPLOAD_BASE}/files?${query}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
}

async function multipartUpdate(fileId, metadata, mediaBlob) {
  const { boundary, body } = makeMultipartBody(metadata, mediaBlob);
  const query = new URLSearchParams({ uploadType: "multipart", supportsAllDrives: "true", fields: DRIVE_FILE_FIELDS });
  return driveFetch(`${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?${query}`, {
    method: "PATCH",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
}

async function noteFromDriveFile(file, saved = null) {
  const cache = state.noteCache;
  let content = saved;
  if (!content) {
    const cached = state.noteCache.get(file.id);
    try {
      content = file.modifiedTime && cached?.modified === file.modifiedTime ? cached.content : JSON.parse(await (await fetchDriveBlob(file.id)).text());
      if (!content || typeof content.content !== "string") throw new Error("備註格式不符");
    } catch (error) {
      if (error.status === 401) throw error;
      return { id:file.id, title:file.name, content:"讀取失敗，請重新整理後再試", createdTime:file.createdTime,
        uploader:driveUploader(file), attachments:[], permissions:{canEdit:false,canDelete:false} };
    }
  }
  if (file.modifiedTime) {
    cache.set(file.id,{modified:file.modifiedTime,content});
    if (cache.size > 150) cache.delete(cache.keys().next().value);
  }
  const attachmentRows = Array.isArray(content.attachments)
    ? content.attachments
    : (Array.isArray(content.attachmentIds) ? content.attachmentIds.map((id) => ({ id })) : []);
  const attachments = attachmentRows.map((attachment) => ({
    id: String(attachment.id || ""),
    name: attachment.name || "附件",
    sizeBytes: Number(attachment.sizeBytes || 0),
    mimeType: attachment.mimeType || "application/octet-stream",
    contentUrl: "",
  }));
  const capabilities = file.capabilities || {};
  return {
    id: file.id,
    title: content.title || file.name || "未命名備註",
    content: content.content || "",
    createdTime: file.createdTime,
    modifiedTime: file.modifiedTime,
    uploader: driveUploader(file),
    attachments,
    permissions: {
      canEdit: Boolean(capabilities.canEdit),
      canDelete: Boolean(capabilities.canTrash),
    },
  };
}

async function listNotes(pageSize = 25, pageToken = "") {
  const result = await listManagedFiles("note", { pageSize, pageToken, status: "published" });
  const notes = [];
  const cache = state.noteCache;
  for (let index = 0; index < (result.files || []).length; index += 4) {
    const batch = (result.files || []).slice(index, index + 4);
    if (cache !== state.noteCache) break;
    const mapped = await Promise.all(batch.map(file=>noteFromDriveFile(file)));
    notes.push(...mapped);
  }
  return { notes, nextPageToken: result.nextPageToken || null, canManage: true };
}

function inWorkspace(file, entity) {
  return !file.trashed && file.parents?.includes(currentFolderId()) && file.appProperties?.appId === APP_ID && file.appProperties.entity === entity;
}

async function trashNoteAttachment(id, noteId) {
  const file = await getDriveMetadata(id);
  if (!inWorkspace(file,"noteAttachment") || file.appProperties.noteId !== noteId) throw new Error("附件不屬於這則備註");
  return patchDriveMetadata(id,{trashed:true},"id,trashed");
}

async function setAttachmentState(fileId, status, noteId = "") {
  const metadata = await getDriveMetadata(fileId);
  if (!inWorkspace(metadata,"noteAttachment")) throw makeApiError("附件分類不正確", 422, "INVALID_ATTACHMENT");
  const appProperties = { ...(metadata.appProperties || {}), status };
  if (noteId) appProperties.noteId = noteId;
  return patchDriveMetadata(fileId, { appProperties });
}

async function createNote(payload) {
  const folderId = currentFolderId();
  const title = String(payload.title || "").trim();
  const content = String(payload.content || "").trim();
  const noteId = String(payload.draftId || uid()).slice(0, 80);
  if (!title || !content) throw makeApiError("備註標題與內容不能為空白", 400, "NOTE_REQUIRED");
  const attachmentIds = [...new Set((payload.attachmentIds || []).map(String))].slice(0, 20);
  const attachments = [];
  for (const id of attachmentIds) {
    const file = await getDriveMetadata(id);
    if (!inWorkspace(file,"noteAttachment")) throw new Error("附件不存在或已移出目前資料夾");
    attachments.push({ id: file.id, name: file.name, sizeBytes: Number(file.size || 0), mimeType: file.mimeType });
  }
  const json = new Blob([JSON.stringify({ schema: 1, title, content, attachmentIds, attachments })], { type: "application/json" });
  const created = await multipartCreate({
    name: title.slice(0, 200),
    parents: [folderId],
    mimeType: "application/json",
    appProperties: {
      appId: APP_ID,
      schema: "1",
      entity: "note",
      status: "published",
      noteId,
      ...uploaderProperties(),
    },
  }, json);
  await Promise.allSettled(attachmentIds.map((id) => setAttachmentState(id, "attached", noteId)));
  return noteFromDriveFile(created,{title,content,attachments,attachmentIds});
}

async function updateNote(noteFileId, payload) {
  const title = String(payload.title || "").trim();
  const content = String(payload.content || "").trim();
  if (!title || !content) throw makeApiError("備註標題與內容不能為空白", 400, "NOTE_REQUIRED");
  const metadata = await getDriveMetadata(noteFileId);
  if (!inWorkspace(metadata,"note")) throw new Error("這則備註已移動或移除");
  if (payload.baseModified && payload.baseModified !== metadata.modifiedTime) throw new Error("備註已在其他裝置變更，請複製目前內容並重新整理");
  const previous = JSON.parse(await (await fetchDriveBlob(noteFileId)).text());
  const noteId = String(metadata.appProperties?.noteId || noteFileId).slice(0, 80);
  const attachmentIds = [...new Set((payload.attachmentIds || []).map(String))].slice(0, 20);
  const attachments = [];
  for (const id of attachmentIds) {
    const file = await getDriveMetadata(id);
    if (!inWorkspace(file,"noteAttachment")) throw new Error("附件不存在或已移出目前資料夾");
    attachments.push({ id: file.id, name: file.name, sizeBytes: Number(file.size || 0), mimeType: file.mimeType });
  }
  const previousIds = new Set((previous.attachmentIds || previous.attachments?.map((item) => item.id) || []).map(String));
  const nextIds = new Set(attachmentIds);
  const removed = [...previousIds].filter((id) => !nextIds.has(id));
  const json = new Blob([JSON.stringify({ schema: 1, title, content, attachmentIds, attachments })], { type: "application/json" });
  const updated = await multipartUpdate(noteFileId, {
    name: title.slice(0, 200),
    mimeType: "application/json",
    appProperties: metadata.appProperties || {},
  }, json);
  await Promise.allSettled(attachmentIds.map(id => setAttachmentState(id,"attached",noteId)));
  await Promise.allSettled(removed.map(id => trashNoteAttachment(id,noteId)));
  return noteFromDriveFile(updated,{title,content,attachments,attachmentIds});
}

async function deleteNote(noteFileId) {
  const metadata = await getDriveMetadata(noteFileId);
  if (metadata.appProperties?.entity !== "note") {
    throw makeApiError("指定項目不是備註", 422, "INVALID_NOTE");
  }

  let attachmentIds = [];
  try {
    const blob = await fetchDriveBlob(noteFileId);
    const content = JSON.parse(await blob.text());
    attachmentIds = [...new Set(
      (content.attachmentIds || content.attachments?.map((item) => item.id) || [])
        .map(String)
        .filter(Boolean),
    )].slice(0, 20);
  } catch {
    attachmentIds = [];
  }

  // 先確認備註本身可移到垃圾桶；成功後再清理其附件，避免刪除失敗時先失去附件。
  await patchDriveMetadata(noteFileId, { trashed: true }, "id,trashed");
  const attachmentResults = await Promise.allSettled(
    attachmentIds.map(id => trashNoteAttachment(id,metadata.appProperties.noteId || noteFileId)),
  );
  return {
    id: noteFileId,
    attachmentCount: attachmentIds.length,
    attachmentFailures: attachmentResults.filter((result) => result.status === "rejected").length,
  };
}

async function storageCandidates(olderThanHours = 168) {
  const threshold = Date.now() - Number(olderThanHours || 168) * 3600000;
  const entities = [
    ["file", "pending"],
    ["photo", "pending"],
    ["noteAttachment", "pending"],
    // Never remove finalized attachments automatically: a note may still reference them.
  ];
  const candidates = [];
  for (const [entity, status] of entities) {
    const tokens = new Set();
    let pageToken = "";
    do {
      const result = await listManagedFiles(entity, { pageSize: 250, status, pageToken });
      for (const file of result.files || []) {
        if (new Date(file.createdTime).getTime() < threshold && inWorkspace(file,entity)) candidates.push(file);
      }
      pageToken = result.nextPageToken;
      if (pageToken && tokens.has(pageToken)) throw new Error("無法完成檢查，請稍後重試");
      tokens.add(pageToken);
    } while (pageToken);
  }
  return {
    candidates: candidates.map((file) => ({ id: file.id, name: file.name, sizeBytes: Number(file.size || 0) })),
    totalBytes: candidates.reduce((sum, file) => sum + Number(file.size || 0), 0),
  };
}

async function api(path, options = {}) {
  const parsed = new URL(path, location.origin);
  const pathname = parsed.pathname;
  const method = String(options.method || "GET").toUpperCase();
  let body = {};
  if (typeof options.body === "string" && options.body) {
    try { body = JSON.parse(options.body); } catch { body = {}; }
  }

  if (pathname === "/api/config" && method === "GET") {
    const settings = directSettings();
    return {
      apiReady: true,
      driveConfigured: Boolean(settings.folderId),
      googleClientId: settings.googleClientId,
      folderName: settings.folderName,
      setupRequired: !settings.folderId,
      storageMode: "瀏覽器直接連線 Google Drive",
      anonymousUploads: false,
      publicDownloads: false,
      ipDisplayMode: "none",
      uploadChunkBytes: CONFIG.UPLOAD_CHUNK_BYTES,
    };
  }

  if (pathname === "/api/admin/settings" && method === "GET") {
    const settings = directSettings();
    return {
      revision: 1,
      googleClientId: settings.googleClientId,
      folderInput: settings.folderInput,
      folderId: settings.folderId,
      folderName: settings.folderName,
      folderWebViewLink: safeDriveFolderLink("", settings.folderId),
      setupRequired: !settings.folderId,
      storageLocked: false,
    };
  }

  if (pathname === "/api/admin/settings" && method === "PATCH") {
    const googleClientId = normalizeGoogleClientId(body.googleClientId);
    if (!isValidGoogleClientId(googleClientId)) throw makeApiError("Google Web Client ID 格式不正確", 400, "INVALID_CLIENT_ID");
    const folder = await resolveDriveFolder(body.folderInput);
    const next = saveDirectSettings({
      googleClientId,
      folderInput: body.folderInput,
      folderId: folder.id,
      folderName: folder.name,
    });
    return {
      revision: 1,
      googleClientId: next.GOOGLE_CLIENT_ID,
      folderInput: next.FOLDER_INPUT,
      folderId: next.DRIVE_FOLDER_ID,
      folderName: next.DRIVE_FOLDER_NAME,
      folderWebViewLink: folder.webViewLink || safeDriveFolderLink("", folder.id),
      setupRequired: false,
      storageLocked: false,
      folderCreated: false,
      reloadRequired: false,
    };
  }

  if (pathname === "/api/admin/storage" && method === "GET") return storageCandidates(168);
  if (pathname === "/api/admin/storage/cleanup" && method === "POST") {
    const result = await storageCandidates(Number(body.olderThanHours || 168));
    const results = [];
    for (const candidate of result.candidates) {
      try {
        await patchDriveMetadata(candidate.id, { trashed: true }, "id,trashed");
        results.push({ id: candidate.id, success: true });
      } catch (error) {
        results.push({ id: candidate.id, success: false, message: error.message });
      }
    }
    return { results };
  }

  if (pathname === "/api/files" && method === "GET") {
    const kind = parsed.searchParams.get("kind") || "file";
    const result = await listManagedFiles(kind, {
      pageSize: parsed.searchParams.get("pageSize") || 100,
      pageToken: parsed.searchParams.get("pageToken") || "",
      status: "ready",
    });
    return {
      files: (result.files || []).map((file) => publicDriveRecord(file, kind)),
      nextPageToken: result.nextPageToken || null,
      canManage: true,
    };
  }

  const fileMatch = pathname.match(/^\/api\/files\/([^/]+)$/);
  if (fileMatch && method === "PATCH") {
    const fileId = decodeURIComponent(fileMatch[1]);
    const updated = await patchDriveMetadata(fileId, { name: String(body.name || "").slice(0, 200) });
    return { file: publicDriveRecord(updated, updated.appProperties?.entity || "file") };
  }

  if (pathname === "/api/files/batch-trash" && method === "POST") {
    const results = [];
    for (const id of [...new Set((body.ids || []).map(String))].slice(0, 200)) {
      try {
        await patchDriveMetadata(id, { trashed: true }, "id,trashed");
        results.push({ id, success: true });
      } catch (error) {
        results.push({ id, success: false, message: error.message });
      }
    }
    return { results };
  }

  if (pathname === "/api/uploads/session" && method === "POST") {
    return { session: await createResumableSession(body) };
  }
  const finalizeMatch = pathname.match(/^\/api\/uploads\/([^/]+)\/finalize$/);
  if (finalizeMatch && method === "POST") {
    return { file: await finalizeResumableSession(decodeURIComponent(finalizeMatch[1])) };
  }

  if (pathname === "/api/notes" && method === "GET") {
    return listNotes(parsed.searchParams.get("pageSize") || 25, parsed.searchParams.get("pageToken") || "");
  }
  if (pathname === "/api/notes" && method === "POST") return { note: await createNote(body) };
  const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
  if (noteMatch && method === "PATCH") return { note: await updateNote(decodeURIComponent(noteMatch[1]), body) };
  if (noteMatch && method === "DELETE") return { result: await deleteNote(decodeURIComponent(noteMatch[1])) };

  throw makeApiError(`不支援的前端 API 路徑：${pathname}`, 404, "UNSUPPORTED_ROUTE");
}

const FILE_COLUMNS = {
  name: { label: "檔案名稱", sortable: true },
  uploader: { label: "上傳者", sortable: true },
  sizeBytes: { label: "大小", sortable: true },
  extension: { label: "副檔名", sortable: true },
  createdTime: { label: "上傳時間", sortable: true },
};
const DEFAULT_COLUMN_ORDER = ["name", "uploader", "sizeBytes", "extension", "createdTime"];
const DEFAULT_SETTING_ORDER = ["drive", "upload", "auth", "privacy"];

const state = {
  route: "files",
  user: null,
  canManage: false,
  accessToken: "",
  tokenExpiresAt: 0,
  tokenClient: null,
  tokenClientId: "",
  authNeedsReconnect: false,
  authRequestInFlight: false,
  googleIdentityStatus: "idle",
  googleIdentityError: "",
  files: [],
  photos: [],
  notes: [],
  noteCache: new Map(),
  filesLoaded: false,
  photosLoaded: false,
  notesLoaded: false,
  selectedFiles: new Set(),
  selectedPhotos: new Set(),
  zipBusy: { files: false, photos: false },
  sort: readLocalJson("drivedock_file_sort", { key: "createdTime", direction: "desc" }),
  columnOrder: readLocalJson("drivedock_column_order", DEFAULT_COLUMN_ORDER).filter((key) => FILE_COLUMNS[key]),
  fileSearch: "",
  fileFilter: "all",
  fileLimit: 50,
  photoLimit: 36,
  loading: {},
  lastRead: {},
  errors: {},
  pendingAction: null,
  booted: false,
  trashBusy: false,
  noteBusy: false,
  photoFilter: "all",
  upload: {
    kind: "file",
    queue: [],
    active: false,
    opener: null,
    transferredBytes: 0,
    speedSamples: [],
  },
  noteAttachments: [],
  noteExistingAttachments: [],
  noteReadOnly: false,
  deletingNoteIds: new Set(),
  viewerPhoto: null,
  viewerPhotoPngBlob: null,
  photoPngCache: new Map(),
  copyingPhotoId: "",
  downloadingIds: new Set(),
  installPrompt: null,
  apiConfig: null,
  adminSettings: null,
  googleClientId: CONFIG.GOOGLE_CLIENT_ID,
  googleSignInClientId: "",
  pendingFolderInput: "",
  photoObjectUrl: "",
  googleSetupBusy: false,
  googleSetupDirty: false,
  googleSetupFeedback: null,
  lastModalFocus: null,
  version: {
    current: APP_VERSION,
    latest: "",
    buildDate: APP_BUILD_DATE,
    cacheName: APP_CACHE_NAME,
    lastChecked: readLocalJson("drivedock_last_update_check", null),
    checking: false,
    updating: false,
    updateAvailable: false,
    error: "",
    releaseNotes: [],
    autoUpdate: readLocalJson("drivedock_auto_update", true) !== false,
  },
};

if (state.columnOrder.length !== DEFAULT_COLUMN_ORDER.length) {
  state.columnOrder = [...DEFAULT_COLUMN_ORDER];
}

const ROUTES = {
  files: { title: "檔案", eyebrow: "P0 · GOOGLE DRIVE" },
  notes: { title: "備註", eyebrow: "P1 · SHARED NOTES" },
  photos: { title: "相片", eyebrow: "P2 · VISUAL LIBRARY" },
  settings: { title: "設定", eyebrow: "P3 · CONTROL CENTER" },
};

function renderVersionInfo() {
  const version = state.version;
  const currentLabel = formatVersion(version.current);
  const latestLabel = version.latest ? formatVersion(version.latest) : "尚未取得";
  const topValue = $("#top-version-value");
  if (topValue) topValue.textContent = currentLabel;
  if ($("#settings-version-pill")) $("#settings-version-pill").textContent = currentLabel;
  if ($("#overview-version")) $("#overview-version").textContent = currentLabel;
  if ($("#current-version-value")) $("#current-version-value").textContent = currentLabel;
  if ($("#latest-version-value")) $("#latest-version-value").textContent = version.checking ? "檢查中" : latestLabel;
  if ($("#build-date-value")) $("#build-date-value").textContent = version.buildDate || APP_BUILD_DATE;
  if ($("#cache-version-value")) $("#cache-version-value").textContent = version.cacheName || APP_CACHE_NAME;
  if ($("#last-update-check")) $("#last-update-check").textContent = formatCheckTime(version.lastChecked);
  if ($("#auto-update-toggle")) $("#auto-update-toggle").checked = version.autoUpdate;

  const status = $("#update-status-panel");
  const stateBadge = $("#version-setting-state");
  const overviewState = $("#overview-update-state");
  const updateButton = $("#apply-update");
  const checkButton = $("#check-update");
  if (!status || !stateBadge || !overviewState || !updateButton || !checkButton) return;

  let statusState = "current";
  let title = version.latest ? "已是最新版本" : "尚未檢查更新";
  let message = `目前使用 ${currentLabel}，系統會在啟動時自動檢查更新。`;
  let icon = "✓";
  let badge = version.latest ? "最新版" : "待檢查";

  if (version.updating) {
    statusState = "updating";
    title = "正在套用更新";
    message = "正在更新離線快取與程式檔案，完成後會自動重新載入。";
    icon = "↻";
    badge = "更新中";
  } else if (version.checking) {
    statusState = "checking";
    title = "正在檢查版本";
    message = "正在讀取最新版本資訊。";
    icon = "↻";
    badge = "檢查中";
  } else if (version.error) {
    statusState = "error";
    title = "暫時無法檢查更新";
    message = version.error;
    icon = "!";
    badge = "檢查失敗";
  } else if (version.updateAvailable) {
    statusState = "available";
    title = `發現新版本 ${latestLabel}`;
    message = version.releaseNotes[0] || "可立即更新至最新版本。";
    icon = "↑";
    badge = "可更新";
  }

  status.dataset.state = statusState;
  $("#update-status-title").textContent = title;
  $("#update-status-message").textContent = message;
  $(".update-status-icon", status).textContent = icon;
  stateBadge.textContent = badge;
  overviewState.textContent = version.updating
    ? "正在更新"
    : version.updateAvailable
      ? `可更新至 ${latestLabel}`
      : version.error
        ? "更新檢查失敗"
        : version.checking
          ? "正在檢查"
          : version.latest ? "已是最新版本" : "尚未檢查";
  updateButton.hidden = !version.updateAvailable;
  updateButton.disabled = version.updating || version.checking || !navigator.onLine;
  checkButton.disabled = version.updating || version.checking || !navigator.onLine;
}

async function checkForAppUpdate({ manual = false, autoApply = true } = {}) {
  if (state.version.checking || state.version.updating) return false;
  if (!navigator.onLine) {
    state.version.checking = false;
    state.version.error = "目前沒有網路連線，恢復連線後再檢查。";
    renderVersionInfo();
    if (manual) showToast("目前離線，無法檢查更新", "error");
    return false;
  }

  state.version.checking = true;
  state.version.error = "";
  renderVersionInfo();
  try {
    const url = new URL(VERSION_MANIFEST_URL, location.href);
    url.searchParams.set("_", String(Date.now()));
    const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`版本伺服器回應 ${response.status}`);
    const manifest = await response.json();
    const latest = String(manifest.version || "").trim();
    if (!/^\d+\.\d+\.\d+$/.test(latest)) throw new Error("版本檔格式不正確");

    state.version.latest = latest;
    state.version.buildDate = String(manifest.buildDate || state.version.buildDate || APP_BUILD_DATE);
    state.version.cacheName = String(manifest.cacheName || `drivedock-v${latest}`);
    state.version.releaseNotes = Array.isArray(manifest.releaseNotes) ? manifest.releaseNotes.filter(Boolean).slice(0, 5) : [];
    state.version.updateAvailable = compareVersions(latest, APP_VERSION) > 0;
    state.version.lastChecked = new Date().toISOString();
    state.version.error = "";
    localStorage.setItem("drivedock_last_update_check", JSON.stringify(state.version.lastChecked));
    renderVersionInfo();

    if (state.version.updateAvailable) {
      if (manual) showToast(`發現新版本 ${formatVersion(latest)}`);
      if (autoApply && state.version.autoUpdate) await applyAppUpdate({ automatic: true });
      return true;
    }
    // A fresh HTML/script can already match the release while its worker is still waiting.
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration("./");
      state.version.workerPending = Boolean(registration?.waiting);
      if (state.version.workerPending && autoApply && state.version.autoUpdate) {
        await applyAppUpdate({ automatic: true });
      }
    }
    if (manual) showToast(`目前已是最新版本 ${formatVersion(APP_VERSION)}`);
    return false;
  } catch (error) {
    state.version.error = `請確認 version.json 與網路狀態。${error?.message ? `（${error.message}）` : ""}`;
    if (manual) showToast("版本檢查失敗", "error");
    return false;
  } finally {
    state.version.checking = false;
    renderVersionInfo();
  }
}

function updateWouldInterruptWork() {
  return restoring || busyWorkspace() || unresolvedItems().length || state.authRequestInFlight || transfer?.url ||
    state.googleSetupBusy || state.googleSetupDirty || state.downloadingIds.size > 0 ||
    state.deletingNoteIds.size > 0 || Boolean(state.copyingPhotoId) ||
    Boolean($("#note-modal:not([hidden]), #rename-modal:not([hidden]), #upload-modal:not([hidden])"));
}

let deferredUpdateTimer = null;
function deferAutomaticUpdate() {
  clearTimeout(deferredUpdateTimer);
  deferredUpdateTimer = setTimeout(() => {
    if (state.version.autoUpdate && (state.version.updateAvailable || state.version.workerPending)) void applyAppUpdate({ automatic: true });
  }, 5000);
}

function waitForWorkerState(worker, wanted, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    if (!worker) { reject(new Error("更新程式尚未就緒")); return; }
    let timer;
    const finish = (error) => {
      clearTimeout(timer); worker.removeEventListener("statechange", changed);
      error ? reject(error) : resolve();
    };
    const changed = () => {
      if (wanted.includes(worker.state)) finish();
      else if (worker.state === "redundant") finish(new Error("更新下載失敗，請稍後重試"));
    };
    timer = setTimeout(() => finish(new Error("更新等待逾時，請稍後重試")), timeoutMs);
    worker.addEventListener("statechange", changed); changed();
  });
}

function getWorkerVersion(worker) {
  return new Promise((resolve, reject) => {
    if (!worker) { reject(new Error("更新程式尚未就緒")); return; }
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(new Error("無法確認更新版本")); }, 5000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer); channel.port1.close(); resolve(event.data?.version);
    };
    worker.postMessage({ type: "GET_VERSION" }, [channel.port2]);
  });
}

async function applyAppUpdate({ automatic = false } = {}) {
  if (state.version.updating) return;
  if (updateWouldInterruptWork()) {
    if (automatic) deferAutomaticUpdate();
    else showToast("請先完成上傳、下載或編輯，再套用更新", "error");
    return;
  }
  state.version.updating = true;
  state.version.error = "";
  renderVersionInfo();
  try {
    if (!("serviceWorker" in navigator)) throw new Error("此瀏覽器不支援自動更新，請重新開啟網頁");
    const registration = await navigator.serviceWorker.getRegistration("./") || await registerServiceWorker();
    if (!registration) throw new Error("無法啟用更新服務，請確認使用 HTTPS");
    await Promise.race([registration.update(), wait(20000).then(() => { throw new Error("更新檢查逾時"); })]);
    const installing = registration.installing;
    if (installing) await waitForWorkerState(installing, ["installed", "activated"]);
    const candidate = registration.waiting || registration.active;
    const receivedVersion = await getWorkerVersion(candidate);
    if (receivedVersion !== state.version.latest) throw new Error("新版本檔案尚未部署完整，請稍後再試");
    if (registration.waiting) {
      candidate.postMessage({ type: "SKIP_WAITING" });
      await waitForWorkerState(candidate, ["activated"]);
    }
    if (updateWouldInterruptWork()) {
      state.version.updating = false;
      renderVersionInfo();
      if (automatic) deferAutomaticUpdate();
      else showToast("操作完成後，請再按套用更新");
      return;
    }
    sessionStorage.setItem("drivedock_update_notice", `已更新至 ${formatVersion(receivedVersion)}`);
    location.reload();
  } catch (error) {
    state.version.updating = false;
    state.version.error = `更新套用失敗：${error.message}`;
    renderVersionInfo();
    if (!automatic) showToast("更新失敗，請稍後再試", "error");
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
    if (registration.installing) await waitForWorkerState(registration.installing, ["installed", "activated"]);
    return registration;
  } catch (error) {
    console.warn("Service worker registration failed", error);
    return null;
  }
}

function routeFromHash() {
  const value = location.hash.replace(/^#/, "").split("?")[0];
  return ROUTES[value] ? value : "files";
}

function applyRoute() {
  const nextRoute = routeFromHash();
  if (state.route !== nextRoute) $("#main-content").scrollTop = 0;
  state.route = nextRoute;
  $$("[data-route]").forEach((page) => page.classList.toggle("is-active", page.dataset.route === state.route));
  $$('[data-route-link]').forEach((link) => {
    if (link.dataset.routeLink === state.route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("#page-title").textContent = ROUTES[state.route].title;
  $("#page-eyebrow").textContent = ROUTES[state.route].eyebrow;
  document.title = `${ROUTES[state.route].title} · 雲匣 DriveDock`;

  void loadCurrent();
  if (state.route === "settings") {
    if (state.canManage && !state.adminSettings && !state.googleSetupBusy) void loadAdminSettings();
  }

  const query = location.hash.split("?")[1] || "";
  if (state.booted && state.route === "files" && new URLSearchParams(query).get("upload") === "file") {
    history.replaceState(null, "", `${location.pathname}${location.search}#files`);
    if (hasDriveSession() && currentFolderId()) openUpload("file");
  }
  $("#main-content").focus({ preventScroll: true });
}

function updateOnlineStatus() {
  const online = navigator.onLine;
  const dot = $("#connection-dot");
  dot.classList.toggle("is-online", online);
  dot.classList.toggle("is-offline", !online);
  $("#connection-label").textContent = online ? "網路連線正常" : "離線模式";
  if (!online) setSyncStatus("離線，暫停上傳", "offline");
  else if (!hasDriveSession()) setSyncStatus(state.user ? "帳號已記住，點一下恢復連線" : "請登入 Google", state.user ? "checking" : "offline");
  else if (!currentFolderId()) setSyncStatus("請設定 Drive 資料夾", "checking");
  else setSyncStatus("Drive 已連線", "online");
  $("#scan-storage").disabled = !hasDriveSession() || !currentFolderId() || !online;
  $("#cleanup-storage").disabled = !hasDriveSession() || !currentFolderId() || !online;
  renderGoogleSetup();
}

function setSyncStatus(label, status = "checking") {
  const pill = $("#sync-pill");
  $("span:last-child", pill).textContent = label;
  pill.title = label;
  pill.setAttribute("aria-label", label);
  const dot = $(".status-dot", pill);
  dot.classList.toggle("is-online", status === "online");
  dot.classList.toggle("is-offline", status === "offline");
}

function applyTheme(theme, persist = true) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  $("meta[name='theme-color']")?.setAttribute("content", next === "dark" ? "#0d1524" : "#f3f6fb");
  $("#theme-toggle").replaceChildren(glyph(next === "dark" ? "sun" : "moon"));
  $("#theme-toggle").setAttribute("aria-label", next === "dark" ? "切換亮色模式" : "切換深色模式");
  $("#setting-theme-toggle").textContent = next === "dark" ? "切換為淺色" : "切換為深色";
  if (persist) localStorage.setItem("drivedock_theme", next);
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

function isGoogleIdentityReady() {
  return Boolean(globalThis.google?.accounts?.oauth2?.initTokenClient);
}

function googleIdentityStatusLabel() {
  if (isGoogleIdentityReady() || state.googleIdentityStatus === "ready") return "Google 授權服務已就緒";
  if (state.googleIdentityStatus === "loading") return "正在載入 Google 授權服務…";
  if (state.googleIdentityStatus === "error") return "Google 授權服務載入失敗，點登入可重試";
  return "Google 授權服務尚未載入";
}

function loadGoogleIdentityServices({ forceReload = false } = {}) {
  if (isGoogleIdentityReady()) {
    state.googleIdentityStatus = "ready";
    state.googleIdentityError = "";
    return Promise.resolve(globalThis.google.accounts.oauth2);
  }
  if (googleIdentityLoadPromise && !forceReload) return googleIdentityLoadPromise;

  if (forceReload) {
    document.querySelectorAll('script[data-google-identity-services="true"]').forEach((script) => script.remove());
    googleIdentityLoadPromise = null;
  }

  state.googleIdentityStatus = "loading";
  state.googleIdentityError = "";
  renderAccount();

  googleIdentityLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-identity-services="true"]');
    const script = existing || document.createElement("script");
    let settled = false;
    let pollTimer = 0;
    let timeoutTimer = 0;

    const cleanup = () => {
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    };
    const succeed = () => {
      if (settled || !isGoogleIdentityReady()) return;
      settled = true;
      cleanup();
      resolve(globalThis.google.accounts.oauth2);
    };
    const fail = (message) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(message));
    };
    const handleLoad = () => {
      if (isGoogleIdentityReady()) succeed();
      else fail("Google 授權程式已下載，但初始化資料不完整");
    };
    const handleError = () => fail("無法下載 Google 授權程式，請確認網路或內部網站限制");

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    if (!existing) {
      script.dataset.googleIdentityServices = "true";
      script.src = `${GOOGLE_IDENTITY_SCRIPT_URL}${forceReload ? `?retry=${Date.now()}` : ""}`;
      script.async = true;
      script.defer = true;
      script.referrerPolicy = "no-referrer-when-downgrade";
      document.head.append(script);
    }

    pollTimer = window.setInterval(succeed, 100);
    timeoutTimer = window.setTimeout(
      () => fail("Google 授權服務載入逾時，請確認 accounts.google.com 未被封鎖"),
      GOOGLE_IDENTITY_LOAD_TIMEOUT_MS,
    );
    succeed();
  })
    .then((oauth2) => {
      state.googleIdentityStatus = "ready";
      state.googleIdentityError = "";
      renderAccount();
      initializeGoogleSignIn(0, true);
      return oauth2;
    })
    .catch((error) => {
      state.googleIdentityStatus = "error";
      state.googleIdentityError = error.message || String(error);
      googleIdentityLoadPromise = null;
      renderAccount();
      throw error;
    });

  return googleIdentityLoadPromise;
}

function renderAccount() {
  renderLoginStatus();
  const user = state.user;
  const authorized = hasDriveSession();
  const remembered = Boolean(user && !authorized);
  const identityLoading = state.googleIdentityStatus === "loading" && !isGoogleIdentityReady();
  const avatar = $("#account-avatar");
  avatar.replaceChildren();
  if (user?.picture) {
    const image = make("img");
    image.src = user.picture;
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    avatar.append(image);
  } else {
    avatar.textContent = initials(user?.name || "?");
  }
  $("#account-name").textContent = user?.name || "Google 帳戶";
  $("#account-status").textContent = authorized
    ? "Drive 已授權"
    : identityLoading
      ? "正在載入 Google 授權服務…"
      : remembered
        ? "帳號已記住，點一下恢復連線"
        : state.googleClientId
          ? "點此連接 Google"
          : "尚未設定 Client ID";
  const signInButton = $("#google-signin");
  signInButton.hidden = authorized;
  signInButton.disabled = identityLoading || !navigator.onLine;
  signInButton.textContent = identityLoading
    ? "正在載入 Google…"
    : remembered
      ? "恢復 Google 連線"
      : "使用 Google 登入";
  signInButton.title = googleIdentityStatusLabel();
  $("#google-signout").hidden = !user;
  $("#auth-setting-state").textContent = authorized ? "已授權" : remembered ? "已記住" : "未登入";
  $("#scan-storage").disabled = !authorized || !currentFolderId() || !navigator.onLine;
  $("#cleanup-storage").disabled = !authorized || !currentFolderId() || !navigator.onLine;
  $("#settings-account-avatar").textContent = initials(user?.name || "?");
  $("#settings-account-name").textContent = user?.name || "Google 帳戶";
  $("#settings-account-status").textContent = authorized ? "Google 帳戶已登入" : remembered ? "帳號已記住，授權待恢復" : "尚未登入";
  $("#settings-account-action").textContent = authorized ? "登出" : "連接";
  $("#settings-account-action").toggleAttribute("data-new",!authorized && !user && !state.googleClientId);
  renderGoogleSetup();
}

async function restoreSession() {
  const saved = autoAllowed() ? readPersistedAuth() : null;
  const stored = saved && saved.clientId === state.googleClientId ? saved : null;
  const hint = stored?.user;
  const configuredClientId = normalizeGoogleClientId(state.googleClientId || directSettings().googleClientId || CONFIG.GOOGLE_CLIENT_ID);
  state.user = stored?.user || (hint?.name || hint?.email ? {
    id: String(hint.id || hint.email || ""),
    name: String(hint.name || hint.email || "Google 使用者"),
    email: String(hint.email || ""),
    picture: String(hint.picture || ""),
  } : null);
  state.canManage = false;
  state.accessToken = "";
  state.tokenExpiresAt = 0;
  state.authNeedsReconnect = Boolean(state.user);

  const sameClient = !stored?.clientId || !configuredClientId || stored.clientId === configuredClientId;
  if (!deviceRecord() && stored?.accessToken && stored.tokenExpiresAt > Date.now() + AUTH_VALIDITY_SKEW_MS && sameClient) {
    state.accessToken = stored.accessToken;
    state.tokenExpiresAt = stored.tokenExpiresAt;
    state.canManage = true;
    state.authNeedsReconnect = false;
  }
  if (deviceRecord() && navigator.onLine) await restoreDevice();
  renderAccount();
}

async function finishGoogleAuthorization(response,epoch=generation) {
  if (!response?.access_token) {
    throw makeApiError(response?.error_description || response?.error || "Google 未回傳存取權杖", 401, "TOKEN_FAILED");
  }
  const previousUser = state.user?.id;
  const previousFolder = currentFolderId();
  let profile = response.profile;
  if (!profile) {
    const userResponse = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: "Bearer " + response.access_token },
      cache: "no-store", signal: AbortSignal.timeout(20000),
    });
    if (!userResponse.ok) throw await parseGoogleError(userResponse);
    profile = await userResponse.json();
  }
  if (generation !== epoch) return;
  if (!profile.sub || (response.sub && response.sub !== profile.sub)) throw new Error("無法確認 Google 帳戶");
  lastRenewError = "";
  localStorage.removeItem(BLOCK_KEY);
  state.profileOnly = false;
  if (service && autoLogin()) {
    discardDevice();
    if (validHandle(response.handle)) {
      localStorage.setItem(DEVICE_KEY,JSON.stringify({handle:response.handle,clientId:state.googleClientId,sub:profile.sub,origin:service}));
    } else {
      lastRenewError = "Google 未提供續期權限。請重新授權以啟用自動續期。";
      showToast(lastRenewError,"error");
    }
  }
  state.accessToken = response.access_token;
  state.tokenExpiresAt = Date.now() + Math.max(60, Number(response.expires_in || 3600)) * 1000;
  state.authNeedsReconnect = false;
  localStorage.setItem("drivedock_oauth_granted","1");
  state.user = {
    id: String(profile.sub || profile.id || profile.email || ""),
    name: profile.name || profile.email || "Google 使用者",
    email: profile.email || "",
    picture: profile.picture || "",
  };
  if (previousUser && state.user.id !== previousUser) {
    resetWorkspace();
    showToast("已切換帳戶，請重新選取檔案");
  }
  state.canManage = true;
  persistAuthSession();
  scheduleRenewal();
  renderAccount();
  closeAccountMenu();
  setSyncStatus("Google Drive 已授權", "online");

  const settings = directSettings();
  if (settings.folderInput && (!settings.folderId || state.pendingFolderInput)) {
    try {
      const result = await api("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          googleClientId: state.googleClientId,
          folderInput: state.pendingFolderInput || settings.folderInput,
        }),
      });
      state.adminSettings = normalizeAdminSettings(result);
      state.apiConfig = {
        ...(state.apiConfig || {}),
        googleClientId: result.googleClientId,
        folderName: result.folderName,
        driveConfigured: true,
        setupRequired: false,
      };
      state.pendingFolderInput = "";
      state.googleSetupDirty = false;
      setGoogleSetupFeedback("success", "已連接");
    } catch (error) {
      state.authRequestInFlight = false;
      state.pendingAction = null;
      setGoogleSetupFeedback("error", "資料夾驗證失敗");
      showToast(`Google 已登入，但資料夾無法使用：${error.message}`, "error");
    }
  }

  const action = state.pendingAction;
  state.pendingAction = null;
  state.authRequestInFlight = false;
  if (state.pendingFolderInput || !currentFolderId()) { connectionSettings(); return; }
  if (previousFolder && previousFolder !== currentFolderId()) resetWorkspace();
  state.filesLoaded = state.notesLoaded = state.photosLoaded = false;
  renderSettings();
  updateOnlineStatus();
  void loadCurrent(true);
  if (action && action.until > Date.now() && (!action.key || action.key === accountKey()) && currentFolderId()) {
    void action.run();
    return;
  }
  if (state.route === "settings" && currentFolderId()) location.hash = "#files";
  showToast(`已連接 ${state.user.name} 的 Google Drive`);
}

function initializeGoogleSignIn(attempt = 0, force = false) {
  const clientId = normalizeGoogleClientId(state.googleClientId || directSettings().googleClientId || CONFIG.GOOGLE_CLIENT_ID);
  if (!clientId || !isValidGoogleClientId(clientId) || !isGoogleIdentityReady()) return false;
  if (!force && state.tokenClient && state.tokenClientId === clientId) return true;
  const api = globalThis.google.accounts.oauth2;
  const epoch = generation;
  const useCode = !!service && autoLogin();
  const hint = state.user?.id || state.user?.email;
  const config = {
    client_id: clientId,
    scope: GOOGLE_OAUTH_SCOPE,
    ...(hint ? {login_hint:hint} : {}),
    callback: async response => {
      if (epoch !== generation || !state.authRequestInFlight || clientId !== state.googleClientId) return;
      try {
        if (response.error) throw new Error(response.error_description || response.error);
        const auth = useCode ? await exchangeDeviceCode(response,clientId,epoch) : response;
        if (epoch === generation) await finishGoogleAuthorization(auth,epoch);
      } catch (error) {
        if (epoch !== generation) return;
        state.authRequestInFlight = false;
        state.pendingAction = null;
        state.authNeedsReconnect = Boolean(state.user);
        showToast("Google 授權失敗：" + error.message,"error");
        renderAccount();
      } finally { renderLoginStatus(); }
    },
    error_callback: (error) => {
      if (epoch !== generation) return;
      state.authRequestInFlight = false;
      state.pendingAction = null;
      state.authNeedsReconnect = Boolean(state.user);
      const reason = error?.message || error?.type || "請確認 OAuth 網域設定";
      if (error?.type !== "popup_closed") showToast(`Google 授權視窗失敗：${reason}`, "error");
      renderAccount();
    },
  };
  state.tokenClient = useCode ? api.initCodeClient({...config,ux_mode:"popup"}) : api.initTokenClient(config);
  state.tokenClientId = clientId;
  state.googleSignInClientId = clientId;
  state.googleIdentityStatus = "ready";
  state.googleIdentityError = "";
  renderAccount();
  return true;
}

async function requestGoogleSignIn(options = {}) {
  if (state.authRequestInFlight || restoring) return false;
  try { if (oneTapTried) globalThis.google?.accounts?.id?.cancel?.(); } catch { /* Continue with manual authorization. */ }
  const forceConsent = options?.forceConsent === true;
  const quiet = options?.quiet === true;
  const clientId = normalizeGoogleClientId(state.googleClientId || directSettings().googleClientId || CONFIG.GOOGLE_CLIENT_ID);
  if (!isValidGoogleClientId(clientId)) {
    if (!quiet) {
      location.hash = "#settings";
      showToast("請先填入有效的 Google OAuth Web Client ID", "error");
    }
    return false;
  }
  if (!navigator.onLine) {
    if (!quiet) showToast("目前離線，無法開啟 Google 授權", "error");
    return false;
  }

  if (!isGoogleIdentityReady()) {
    if (!quiet) showToast("正在載入 Google 授權服務…");
    try {
      await loadGoogleIdentityServices({ forceReload: state.googleIdentityStatus === "error" });
    } catch (error) {
      if (!quiet) showToast(`Google 授權服務載入失敗：${error.message}`, "error");
      return false;
    }
  }

  initializeGoogleSignIn(0, true);
  if (!state.tokenClient) {
    if (!quiet) showToast("Google 授權服務初始化失敗，請重新整理後再試", "error");
    return false;
  }
  if (state.authRequestInFlight) return true;
  const hasGrantedBefore = localStorage.getItem("drivedock_oauth_granted") === "1";
  state.authRequestInFlight = true;
  try {
    renderLoginStatus();
    if (service && autoLogin()) state.tokenClient.requestCode();
    else state.tokenClient.requestAccessToken({ prompt: forceConsent || !hasGrantedBefore ? "consent" : "" });
    return true;
  } catch (error) {
    state.authRequestInFlight = false;
    renderLoginStatus();
    if (!quiet) {
      const message = /popup|gesture|allowed/i.test(String(error?.message || ""))
        ? "Google 授權服務已載入，請再按一次「使用 Google 登入」"
        : `無法開啟 Google 授權：${error.message}`;
      showToast(message, "error");
    }
    return false;
  }
}

async function signOut() {
  if (!canSwitch()) return;
  stopAutoSession();
  state.profileOnly = false;
  resetWorkspace();
  if (state.photoObjectUrl) URL.revokeObjectURL(state.photoObjectUrl);
  state.photoObjectUrl = "";
  state.accessToken = "";
  state.tokenExpiresAt = 0;
  state.user = null;
  state.canManage = false;
  state.files = [];
  state.photos = [];
  state.notes = [];
  state.filesLoaded = false;
  state.photosLoaded = false;
  state.notesLoaded = false;
  state.authNeedsReconnect = false;
  state.authRequestInFlight = false;
  state.pendingFolderInput = "";
  state.googleSetupFeedback = null;
  clearPersistedAuth();
  renderAccount();
  renderFiles();
  renderPhotos();
  renderNotes();
  renderSettings();
  closeAccountMenu();
  setSyncStatus("請登入 Google", "offline");
  showToast("已登出此裝置");
}

function toggleAccountMenu() {
  const menu = $("#account-menu");
  menu.hidden = !menu.hidden;
  $("#account-button").setAttribute("aria-expanded", String(!menu.hidden));
}

function closeAccountMenu() {
  $("#account-menu").hidden = true;
  $("#account-button").setAttribute("aria-expanded", "false");
}

function uploaderLabel(record) {
  if (record.uploader?.type === "google") return record.uploader.displayName || "Google 使用者";
  return record.uploader?.ipLabel && record.uploader.ipLabel !== "—"
    ? record.uploader.ipLabel
    : record.uploader?.displayName || "訪客";
}

function getVisibleFiles() {
  const search = state.fileSearch.trim().toLocaleLowerCase("zh-Hant");
  const filtered = state.files.filter((record) => {
    if (state.fileFilter !== "all" && fileType(record.name, record.mimeType)[0] !== state.fileFilter) return false;
    return !search || (record.name + " " + uploaderLabel(record) + " " + record.extension).toLocaleLowerCase("zh-Hant").includes(search);
  });
  const { key, direction } = state.sort;
  const multiplier = direction === "asc" ? 1 : -1;
  return filtered.sort((a, b) => {
    let left = a[key];
    let right = b[key];
    if (key === "uploader") {
      left = uploaderLabel(a);
      right = uploaderLabel(b);
    }
    let comparison;
    if (key === "sizeBytes") comparison = Number(left) - Number(right);
    else if (key === "createdTime") comparison = new Date(left).getTime() - new Date(right).getTime();
    else comparison = String(left || "").localeCompare(String(right || ""), "zh-Hant", { sensitivity: "base" });
    if (comparison !== 0) return comparison * multiplier;
    const timeFallback = new Date(b.createdTime).getTime() - new Date(a.createdTime).getTime();
    if (timeFallback !== 0) return timeFallback;
    return a.id.localeCompare(b.id);
  });
}

function makeUploaderCell(record) {
  const wrapper = make("div", "uploader-cell");
  wrapper.append(make("span", "mini-avatar", initials(record.uploader?.type === "google" ? record.uploader.displayName : "IP")));
  const copy = make("span", "cell-stack");
  copy.append(make("strong", "", uploaderLabel(record)));
  copy.append(
    make(
      "small",
      "",
      record.uploader?.type === "google" ? "Google 帳戶" : record.uploader?.ipLabel ? "訪客 IP（已遮罩）" : "匿名訪客",
    ),
  );
  wrapper.append(copy);
  return wrapper;
}

function moveFileColumn(key, delta) {
  const index = state.columnOrder.indexOf(key);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= state.columnOrder.length) return;
  [state.columnOrder[index], state.columnOrder[target]] = [state.columnOrder[target], state.columnOrder[index]];
  localStorage.setItem("drivedock_column_order", JSON.stringify(state.columnOrder));
  renderFiles();
}

function renderFileHead() {
  const head = $("#file-table-head");
  const row = make("tr");
  const selectTh = make("th");
  selectTh.scope = "col";
  const all = make("input");
  all.type = "checkbox";
  all.id = "select-all-files";
  all.setAttribute("aria-label", "選取目前列表全部檔案");
  all.addEventListener("change",selectResults);
  const allHit = make("label","file-select-hit");
  allHit.append(all);
  selectTh.append(allHit);
  row.append(selectTh);

  const downloadTh = make("th", "", "下載");
  downloadTh.scope = "col";

  const editTh = make("th", "", "改名");
  editTh.scope = "col";

  state.columnOrder.forEach((key, index) => {
    const config = FILE_COLUMNS[key];
    const th = make("th");
    th.scope = "col";
    th.draggable = true;
    th.dataset.columnKey = key;
    th.setAttribute(
      "aria-sort",
      state.sort.key === key ? (state.sort.direction === "asc" ? "ascending" : "descending") : "none",
    );
    const sortButton = make("button", "sort-button");
    sortButton.type = "button";
    sortButton.append(make("span", "", config.label));
    const indicator = make(
      "span",
      "sort-indicator",
      state.sort.key === key ? (state.sort.direction === "asc" ? "↑" : "↓") : "↕",
    );
    indicator.setAttribute("aria-hidden", "true");
    sortButton.append(indicator);
    sortButton.addEventListener("click", () => {
      if (state.sort.key === key) state.sort.direction = state.sort.direction === "asc" ? "desc" : "asc";
      else state.sort = { key, direction: key === "createdTime" ? "desc" : "asc" };
      localStorage.setItem("drivedock_file_sort", JSON.stringify(state.sort));
      renderFiles();
    });
    th.append(sortButton);

    const movers = make("span", "column-movers");
    const left = make("button", "column-move", "‹");
    left.type = "button";
    left.disabled = index === 0;
    left.title = `將「${config.label}」往左移`;
    left.setAttribute("aria-label", left.title);
    left.addEventListener("click", (event) => {
      event.stopPropagation();
      moveFileColumn(key, -1);
    });
    const right = make("button", "column-move", "›");
    right.type = "button";
    right.disabled = index === state.columnOrder.length - 1;
    right.title = `將「${config.label}」往右移`;
    right.setAttribute("aria-label", right.title);
    right.addEventListener("click", (event) => {
      event.stopPropagation();
      moveFileColumn(key, 1);
    });
    movers.append(left, right);
    th.append(movers);

    th.addEventListener("dragstart", () => {
      th.classList.add("is-dragging");
      state.draggedColumn = key;
    });
    th.addEventListener("dragend", () => {
      th.classList.remove("is-dragging");
      delete state.draggedColumn;
      $$(".is-drag-target", head).forEach((node) => node.classList.remove("is-drag-target"));
    });
    th.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (state.draggedColumn && state.draggedColumn !== key) th.classList.add("is-drag-target");
    });
    th.addEventListener("dragleave", () => th.classList.remove("is-drag-target"));
    th.addEventListener("drop", (event) => {
      event.preventDefault();
      const from = state.columnOrder.indexOf(state.draggedColumn);
      const to = state.columnOrder.indexOf(key);
      if (from >= 0 && to >= 0 && from !== to) {
        const [moved] = state.columnOrder.splice(from, 1);
        state.columnOrder.splice(to, 0, moved);
        localStorage.setItem("drivedock_column_order", JSON.stringify(state.columnOrder));
        renderFiles();
      }
    });
    row.append(th);
  });
  row.append(downloadTh, editTh);
  head.replaceChildren(row);
}

function buildFileCell(record, key) {
  const td = make("td");
  td.dataset.column = key;
  if (key === "name") {
    const name = make("button", "file-name-download");
    name.type = "button";
    name.title = "下載 " + record.name;
    name.setAttribute("aria-label", name.title);
    const copy = make("span","file-caption");
    copy.append(nameParts(record.name),make("small","",formatBytes(record.sizeBytes) + " · " + formatDate(record.createdTime,false)));
    name.append(fileMark(record.name,record.mimeType),copy);
    name.addEventListener("click", () => downloadDriveItem(record, name));
    td.append(name);
  } else if (key === "uploader") {
    td.append(makeUploaderCell(record));
    td.title = uploaderLabel(record);
  } else if (key === "sizeBytes") td.textContent = formatBytes(record.sizeBytes);
  else if (key === "extension") td.textContent = record.extension.toUpperCase();
  else if (key === "createdTime") {
    const stamp = formatDate(record.createdTime);
    td.title = stamp;
    td.textContent = stamp;
  }
  return td;
}

function fileRow(record) {
  const row = make("tr");
  row.dataset.fileId = record.id;
  const selectTd = make("td");
  selectTd.dataset.column = "select";
  const checkbox = make("input");
  checkbox.type = "checkbox";
  checkbox.setAttribute("aria-label", "選取 " + record.name);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) state.selectedFiles.add(record.id);
    else state.selectedFiles.delete(record.id);
    syncSelection();
  });
  const hit = make("label", "file-select-hit");
  hit.append(checkbox);
  selectTd.append(hit);
  row.append(selectTd);
  state.columnOrder.forEach((key) => row.append(buildFileCell(record, key)));
  for (const key of ["download","edit"]) {
    const dl = key === "download";
    const td = make("td");
    td.dataset.column = key;
    const action = make("button", dl ? "row-action file-download-action" : "row-action edit-action");
    action.type = "button";
    action.append(glyph(dl ? "download" : "pencil"));
    action.disabled = !dl && !record.permissions.canRename;
    action.title = action.disabled ? "沒有重新命名權限" : (dl ? "下載 " : "重新命名 ") + record.name;
    action.setAttribute("aria-label",action.title);
    action.addEventListener("click", () => dl ? downloadDriveItem(record,action) : openRename(record));
    td.append(action);
    row.append(td);
  }
  return row;
}

let currentResults = [];
function syncSelection() {
  const count = state.selectedFiles.size;
  const page = $("#page-files");
  if (count) page.classList.add("is-selecting");
  const selecting = page.classList.contains("is-selecting");
  $("#toggle-file-selection").setAttribute("aria-pressed",String(selecting));
  $("#toggle-file-selection").textContent = selecting ? "完成" : "選取";
  $("#batch-line").hidden = !selecting;
  $("#selection-summary").textContent = "已選 " + count;
  $("#selected-file-count").textContent = String(count);
  $("#delete-files").disabled = !count || !navigator.onLine || state.trashBusy || state.zipBusy.files;
  for (const node of $$("#mobile-select-all, #select-all-files")) {
    node.checked = count > 0 && count === currentResults.length;
    node.indeterminate = count > 0 && count < currentResults.length;
    node.disabled = !currentResults.length;
    node.title = "選取所有符合條件的 " + currentResults.length + " 個檔案";
  }
  for (const row of $$("#file-table-body tr")) {
    const checked = state.selectedFiles.has(row.dataset.fileId);
    row.classList.toggle("is-selected",checked);
    $("input",row).checked = checked;
  }
  updateZipControls("files");
}

function clearFileSelection() {
  state.selectedFiles.clear();
  $("#page-files").classList.remove("is-selecting");
}
function resetResults() {
  clearFileSelection();
  state.fileLimit = 50;
  renderFiles();
}
function clearFilters() {
  state.fileSearch = $("#file-search").value = "";
  state.fileFilter = "all";
  resetResults();
}
function selectResults(event) {
  state.selectedFiles = new Set(event.target.checked ? currentResults.map(file => file.id) : []);
  syncSelection();
}

function renderFileSurface() {
  const connected = hasDriveSession() && currentFolderId();
  const ready = Boolean(connected || state.files.length);
  const filtered = Boolean(state.fileSearch.trim() || state.fileFilter !== "all");
  const loading = Boolean(state.loading.files);
  const setup = !state.googleClientId || !directSettings().folderInput || (hasDriveSession() && !currentFolderId());
  $("#page-files").classList.toggle("welcome",!ready);
  $("#library-panel").hidden = !ready;
  $("#refresh-files").disabled = loading;
  $("#refresh-files").classList.toggle("spin",loading);
  $("#files-folder-label").textContent = currentFolderId() ? (directSettings().folderName || "Google Drive") : "尚未連接資料夾";
  $("#shelf-title").textContent = ready ? "拖曳檔案到這裡" : setup ? "連接你的 Google Drive" : "登入雲匣";
  $("#shelf-description").textContent = ready ? "可一次上傳多個檔案，單檔最大 " + formatBytes(CONFIG.MAX_FILE_BYTES) :
    setup ? "用同一個資料夾，在手機和電腦間傳檔。" : "重新連線後，即可查看你的檔案、備註與相片。";
  const btn = $("#shelf-action");
  btn.replaceChildren(glyph(ready ? "upload" : "connect"),ready ? "選擇檔案" : setup ? "設定連線" : "使用 Google 登入");
  if (!ready && !setup && state.profileOnly) {
    $("#shelf-title").textContent = "你好，" + state.user.name;
    $("#shelf-description").textContent = "Google 帳戶已確認，連接 Drive 後即可查看檔案。";
    btn.replaceChildren(glyph("connect"),"連接 Google Drive");
  } else if (!ready && !setup && state.user) {
    $("#shelf-title").textContent = restoring ? "正在恢復連線…" : "歡迎回來，" + state.user.name;
    $("#shelf-description").textContent = !navigator.onLine ? "目前離線，恢復網路後會再試。" : lastRenewError || "請確認 Google 授權，繼續使用雲匣。";
    btn.replaceChildren(glyph("connect"),"恢復 Google 連線");
  }
  const empty = $("#file-empty");
  empty.hidden = currentResults.length > 0;
  $("#file-table").hidden = !empty.hidden;
  $("#toggle-file-selection").disabled = !currentResults.length;
  if (empty.hidden) return;
  const error = state.errors.files || !navigator.onLine;
  $("h3",empty).textContent = loading ? "正在同步…" : error ? "暫時無法讀取" : filtered ? "沒有符合的檔案" : "尚未上傳檔案";
  $("p",empty).textContent = loading ? "正在取得檔案清單" : error ? (navigator.onLine ? state.errors.files : "請檢查網路連線") :
    filtered ? "試試其他檔名或類型。" : "上傳後，點檔名或下載圖示即可儲存到這台裝置。";
  $("#empty-action").hidden = loading;
  $("#empty-action").textContent = error ? "重新整理" : filtered ? "清除篩選" : "上傳檔案";
}

function renderFiles() {
  currentResults = getVisibleFiles();
  const ids = new Set(currentResults.map(r => r.id));
  for (const id of state.selectedFiles) if (!ids.has(id)) state.selectedFiles.delete(id);
  renderFileHead();
  const fragment = document.createDocumentFragment();
  for (const record of currentResults.slice(0,state.fileLimit)) fragment.append(fileRow(record));
  $("#file-table-body").replaceChildren(fragment);
  $("#file-count").textContent = String(currentResults.length);
  $("#file-summary-size").textContent = formatBytes(currentResults.reduce((sum,r) => sum + r.sizeBytes,0));
  $("#mobile-file-sort").value = state.sort.key + ":" + state.sort.direction;
  $$("[data-kind]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.kind === state.fileFilter)));
  $("#more-files").hidden = currentResults.length <= state.fileLimit;
  $("#more-files").textContent = "顯示更多（" + state.fileLimit + " / " + currentResults.length + "）";
  syncSelection();
  renderFileSurface();
}

function accountKey() {
  return [state.googleClientId, state.user?.id || state.user?.email || "", currentFolderId()].join("|");
}
function connectionSettings() {
  $("#connection-settings").open = true;
  location.hash = "#settings";
  if (state.route === "settings") $("#connection-settings").scrollIntoView({block:"start"});
}

function connectThen(type, run) {
  if (renewal) {
    const key = accountKey();
    void renewal.then(ok=>{ if (ok && key===accountKey()) void run(); });
    return;
  }
  if (deviceRecord() && autoAllowed() && !hasDriveSession() && navigator.onLine) {
    const key = accountKey();
    void restoreDevice().then(ok=>{
      if (ok && key===accountKey()) void run();
      else showToast(lastRenewError || "請重新登入 Google","error");
    });
    return;
  }
  if (!state.googleClientId || !directSettings().folderInput || (hasDriveSession() && !currentFolderId())) return connectionSettings();
  if (!navigator.onLine) return showToast("請先連上網路", "error");
  if (state.authRequestInFlight) return showToast("正在等待 Google 登入");
  if (busyWorkspace()) return showToast("請等待目前操作結束後再登入");
  const action = { type, run, key: state.user && currentFolderId() ? accountKey() : "", until: Date.now()+180000 };
  state.pendingAction = action;
  void requestGoogleSignIn().then(started => {
    if (!started && state.pendingAction === action) state.pendingAction = null;
  });
}
function resetWorkspace() {
  state.loading = {};
  state.errors = {};
  state.lastRead = {};
  state.files = []; state.photos = []; state.notes = [];
  state.filesLoaded = state.photosLoaded = state.notesLoaded = false;
  clearFileSelection();
  state.selectedPhotos.clear();
  state.photoPngCache.clear();
  state.pendingAction = null;
  state.nextNotes = "";
  state.noteCache = new Map();
  state.noteExistingAttachments = [];
  state.noteAttachments = [];
  state.upload.queue = [];
  state.upload.notice = "";
  uploadSessions.clear();
  clearTransfer();
  $("#note-form").reset();
  $("#rename-form").reset();
  for (const modal of $$(".modal-backdrop:not([hidden])")) closeModal(modal);
  for (const panel of $$(".zip-progress-panel")) panel.hidden = true;
  renderUploadQueue();
  clearFilters();
  renderPhotos();
  renderNotes();
}
function busyWorkspace() {
  return state.upload.active || state.noteBusy || state.trashBusy || state.zipBusy.files ||
    state.zipBusy.photos || state.downloadingIds.size || state.deletingNoteIds.size || state.renameBusy;
}
function canSwitch() {
  if (busyWorkspace() || state.authRequestInFlight || state.googleSetupBusy || restoring) {
    showToast("請先完成目前的傳輸或編輯", "error");
    return false;
  }
  if (unresolvedItems().length) {
    showToast("請先完成或清空上傳佇列", "error");
    return false;
  }
  return true;
}

function loadCurrent(force = false) {
  if (!state.booted) return;
  if (state.route === "settings") return renderSettings();
  return loadCollection(state.route, force);
}

const renderViews = {files:renderFiles, photos:renderPhotos, notes:renderNotes};
const loadFiles = (force = false) => loadCollection("files",force);
const loadPhotos = (force = false) => loadCollection("photos",force);
const loadNotes = (force = false) => loadCollection("notes",force);

async function loadCollection(route, force = false, append = false) {
  const active = () => route === state.route;
  const render = renderViews[route];
  if (!hasDriveSession() || !currentFolderId() || !navigator.onLine) {
    render(); updateOnlineStatus();
    return;
  }
  if (!force && (state.loading[route] || (state[route+"Loaded"] && Date.now()-state.lastRead[route] < 15000))) return;
  const ticket = {};
  state.loading[route] = ticket;
  const key = accountKey();
  const valid = () => state.loading[route] === ticket && key === accountKey();
  state.errors[route] = "";
  if (active()) setSyncStatus("同步" + ROUTES[route].title + "中");
  if (route === "files") renderFileSurface();
  else $("#refresh-"+route).disabled = true;
  try {
    if (route === "notes") {
      const start = append ? state.nextNotes : "";
      const result = await listNotes(25, start);
      if (!valid()) return;
      const notes = result.notes.map(normalizeNote);
      if (append) state.notes = [...new Map([...state.notes,...notes].map(n=>[n.id,n])).values()];
      else state.notes = notes;
      state.nextNotes = result.nextPageToken;
    } else {
      const items = new Map();
      const tokens = new Set();
      const kind = route === "files" ? "file" : "photo";
      let pageToken = "";
      do {
        const page = await listManagedFiles(kind,{ pageSize:250, pageToken });
        if (!valid()) return;
        for (const raw of page.files || []) items.set(raw.id, publicDriveRecord(raw,kind));
        pageToken = page.nextPageToken || "";
        if (pageToken && tokens.has(pageToken)) throw new Error("清單讀取中斷，請重新整理");
        tokens.add(pageToken);
        if (!state[route].length && pageToken && items.size) {
          state[route] = [...items.values()];
          render();
        }
      } while (pageToken);
      state[route] = [...items.values()];
      if (route === "photos") for (const id of state.selectedPhotos) if (!items.has(id)) state.selectedPhotos.delete(id);
    }
    state[route+"Loaded"] = true;
    state.lastRead[route] = Date.now();
    if (active()) setSyncStatus("Drive 已同步", "online");
  } catch (error) {
    if (!valid()) return;
    state.errors[route] = error.status === 401 ? "請重新登入 Google" : error.message;
    state[route+"Loaded"] = false;
    if (active()) {
      setSyncStatus("同步失敗","offline");
      showToast("無法同步" + ROUTES[route].title + "：" + state.errors[route], "error");
    }
  } finally {
    if (valid()) {
      delete state.loading[route];
      $("#refresh-"+route).disabled = false;
      render();
    }
  }
}

function foregroundRefresh() {
  if (!state.booted || document.hidden || !navigator.onLine || $(".modal-backdrop:not([hidden])") || busyWorkspace()) return;
  if (state.route === "notes" && state.notes.length > 25) return;
  if (Date.now() - (state.lastRead[state.route] || 0) > 5000 && !state.loading[state.route]) void loadCurrent(true);
}

function openRename(record) {
  if (!record.permissions.canRename) {
    showToast("您沒有重新命名這個檔案的權限", "error");
    return;
  }
  $("#rename-file-id").value = record.id;
  $("#rename-file-name").value = record.name;
  openModal("rename-modal", $("#rename-file-name"));
  $("#rename-file-name").select();
}

async function handleRename(event) {
  event.preventDefault();
  if (state.renameBusy) return;
  const id = $("#rename-file-id").value;
  const name = $("#rename-file-name").value.trim();
  if (!name || /[\u0000-\u001f\\/]/.test(name)) {
    showToast("檔案名稱不能為空白，也不能含路徑或控制字元", "error");
    return;
  }
  if (!hasDriveSession()) return connectThen("rename",()=>{ if (!$("#rename-modal").hidden) $("#rename-form").requestSubmit(); });
  const button = $("#rename-form button[type=submit]");
  state.renameBusy = true;
  button.disabled = true;
  try {
    const {file} = await api("/api/files/" + encodeURIComponent(id), {method:"PATCH",body:JSON.stringify({name})});
    state.files = state.files.map(r=>r.id===id ? file : r);
    state.renameBusy = false;
    closeModal($("#rename-modal"));
    renderFiles();
    void loadFiles(true);
    showToast("檔案名稱已更新");
  } catch (error) {
    showToast("重新命名失敗：" + error.message, "error");
  } finally { button.disabled = false; state.renameBusy = false; }
}

function deleteSelectedFiles() { return trashSelected("files"); }
function deleteSelectedPhotos() { return trashSelected("photos"); }
async function trashSelected(kind) {
  if (state.trashBusy || state.zipBusy[kind]) return;
  const photos = kind === "photos";
  const selected = photos ? state.selectedPhotos : state.selectedFiles;
  const records = (photos ? visiblePhotos() : getVisibleFiles()).filter(r=>selected.has(r.id));
  if (!records.length) return;
  if (!hasDriveSession()) return connectThen("trash",()=>trashSelected(kind));
  if (!navigator.onLine) return showToast("請先連上網路","error");
  if (records.length > 200) return showToast("每次最多刪除 200 個，請先縮小篩選範圍","error");
  const names = records.slice(0,3).map(r=>r.name).join("、");
  if (!confirm("確定將「" + names + "」共 " + records.length + " 個項目移到 Google Drive 垃圾桶嗎？")) return;
  state.trashBusy = true;
  const button = photos ? $("#delete-photos") : $("#delete-files");
  button.disabled = true;
  button.setAttribute("aria-busy","true");
  try {
    const allowed = records.filter(r=>r.permissions.canDelete).map(r=>r.id);
    const {results} = await api("/api/files/batch-trash",{method:"POST", body:JSON.stringify({ids:allowed})});
    const success = new Set(results.filter(r=>r.success).map(r=>r.id));
    const failures = records.length - success.size;
    state[kind] = state[kind].filter(r=>!success.has(r.id));
    success.forEach(id=>selected.delete(id));
    if (!photos && !selected.size) clearFileSelection();
    renderViews[kind]();
    if (success.size) void loadCollection(kind,true);
    showToast("已移到垃圾桶 " + success.size + " 個" + (failures ? "，" + failures + " 個未刪除，請確認權限或連線" : ""),failures ? "error" : "success");
  } catch (error) {
    showToast("無法刪除：" + error.message,"error");
  } finally {
    state.trashBusy = false;
    button.removeAttribute("aria-busy");
    if (photos) renderPhotos(); else syncSelection();
  }
}

function visiblePhotos() {
  const current = new Date();
  const startToday = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime();
  const startWeek = startToday - 6 * 86400000;
  return [...state.photos]
    .filter((photo) => {
      const time = new Date(photo.createdTime).getTime();
      if (state.photoFilter === "today") return time >= startToday;
      if (state.photoFilter === "week") return time >= startWeek;
      return true;
    })
    .sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
}

function renderPhotos() {
  const grid = $("#photo-grid");
  const photos = visiblePhotos();
  const fragment = document.createDocumentFragment();

  photos.slice(0,state.photoLimit).forEach((photo) => {
    const card = make("article", `photo-card${state.selectedPhotos.has(photo.id) ? " is-selected" : ""}`);

    const preview = make("button", "photo-open");
    preview.type = "button";
    preview.setAttribute("aria-label", `開啟 ${photo.name}`);
    const image = make("img");
    image.hidden = !photo.thumbnailUrl;
    const placeholder = fileMark(photo.name,photo.mimeType);
    placeholder.hidden = !image.hidden;
    if (!image.hidden) image.src = photo.thumbnailUrl;
    preview.append(placeholder);
    image.alt = photo.name;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      image.hidden = true; placeholder.hidden = false;
    });
    preview.append(image);
    preview.addEventListener("click", () => openPhotoViewer(photo));

    const body = make("div", "photo-card-body");

    const selectLabel = make("label", "photo-select-inline");
    const checkbox = make("input");
    checkbox.type = "checkbox";
    checkbox.checked = state.selectedPhotos.has(photo.id);
    checkbox.setAttribute("aria-label", `選取 ${photo.name}`);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) state.selectedPhotos.add(photo.id);
      else state.selectedPhotos.delete(photo.id);
      card.classList.toggle("is-selected",checkbox.checked);
      $("#photo-batch").hidden = !state.selectedPhotos.size;
  $("#selected-photo-count").textContent = String(state.selectedPhotos.size);
      $("#delete-photos").disabled = !state.selectedPhotos.size || !navigator.onLine || state.trashBusy;
      updateZipControls("photos");
    });
    selectLabel.append(checkbox, make("span", "", "選取"));

    const title = make("div", "photo-card-title");
    title.append(make("strong", "", photo.name));

    const dateLine = make("div", "photo-card-meta", formatDate(photo.createdTime));

    const submeta = make("div", "photo-card-submeta");
    submeta.append(
      make("span", "", uploaderLabel(photo)),
      make("span", "", formatBytes(photo.sizeBytes)),
    );

    const actions = make("div", "photo-card-actions");
    const view = make("button", "secondary-button compact", "預覽");
    view.type = "button";
    view.addEventListener("click", () => openPhotoViewer(photo));

    const download = make(
      "button",
      "secondary-button compact photo-download-action",
      "下載",
    );
    download.type = "button";
    download.disabled = false;
    download.setAttribute("aria-label", `下載 ${photo.name}`);
    download.addEventListener("click", () => downloadDriveItem(photo, download));

    const copy = make(
      "button",
      "secondary-button compact photo-copy-action",
      state.copyingPhotoId === photo.id ? "處理中" : "複製",
    );
    copy.type = "button";
    copy.dataset.photoId = photo.id;
    copy.disabled = Boolean(state.copyingPhotoId);
    copy.setAttribute("aria-label", `複製 ${photo.name}`);
    copy.addEventListener("click", () => {
      openPhotoViewer(photo);
      showToast("正在準備完整圖片；若按鈕顯示可複製，即可直接從預覽右上角複製");
    });

    actions.append(view, download, copy);
    body.append(selectLabel, title, dateLine, submeta, actions);
    card.append(preview, body);
    fragment.append(card);
  });

  grid.replaceChildren(fragment);
  $("#more-photos").hidden = state.photoLimit >= photos.length;
  $("#photo-count").textContent = String(photos.length);
  $("#photo-empty").hidden = photos.length > 0;
  grid.hidden = photos.length === 0;
  $("#photo-batch").hidden = !state.selectedPhotos.size;
  $("#selected-photo-count").textContent = String(state.selectedPhotos.size);
  $("#delete-photos").disabled = state.selectedPhotos.size === 0 || !state.canManage || !navigator.onLine;
  updateZipControls("photos");
}

function cachePhotoPng(photoId, blob) {
  if (!photoId || !(blob instanceof Blob) || !blob.size) return;
  state.photoPngCache.delete(photoId);
  state.photoPngCache.set(photoId, blob);
  while (state.photoPngCache.size > 4) {
    const oldestKey = state.photoPngCache.keys().next().value;
    state.photoPngCache.delete(oldestKey);
  }
}

function updateViewerCopyButton(photo, status = "ready") {
  const button = $("#copy-photo");
  if (!button || state.viewerPhoto?.id !== photo?.id) return;
  const busy = status === "loading" || status === "copying";
  const unavailable = status === "error";
  button.disabled = busy || unavailable;
  button.setAttribute("aria-busy", busy ? "true" : "false");
  button.textContent = status === "loading"
    ? "準備圖片…"
    : status === "copying"
      ? "複製中…"
      : unavailable
        ? "無法複製"
        : "複製圖片";
  button.dataset.mobileLabel = status === "loading" ? "準備中" : status === "copying" ? "處理中" : unavailable ? "失敗" : "複製";
}

function openPhotoViewer(photo) {
  state.viewerPhoto = photo;
  state.viewerPhotoPngBlob = state.photoPngCache.get(photo.id) || null;
  $("#photo-viewer-title").textContent = photo.name;
  $("#photo-viewer-meta").textContent = `${formatDate(photo.createdTime)} · ${formatBytes(photo.sizeBytes)} · ${uploaderLabel(photo)}`;
  const image = $("#photo-viewer-image");
  if (state.photoObjectUrl) URL.revokeObjectURL(state.photoObjectUrl);
  state.photoObjectUrl = "";
  image.src = photo.thumbnailUrl || "./icon-512.png";
  image.alt = photo.name;
  updateViewerCopyButton(photo, state.viewerPhotoPngBlob ? "ready" : "loading");
  openModal("photo-viewer", $("#copy-photo"));

  if (state.viewerPhotoPngBlob) {
    state.photoObjectUrl = URL.createObjectURL(state.viewerPhotoPngBlob);
    image.src = state.photoObjectUrl;
    return;
  }
  void fetchDriveBlob(photo.id)
    .then(async (blob) => {
      if (state.viewerPhoto?.id !== photo.id) return;
      state.photoObjectUrl = URL.createObjectURL(blob);
      image.src = state.photoObjectUrl;
      const pngBlob = await imageBlobToPng(blob);
      cachePhotoPng(photo.id, pngBlob);
      if (state.viewerPhoto?.id === photo.id) {
        state.viewerPhotoPngBlob = pngBlob;
        updateViewerCopyButton(photo, "ready");
      }
    })
    .catch((error) => {
      console.warn("DriveDock preview/copy preparation failed", error);
      if (state.viewerPhoto?.id === photo.id) updateViewerCopyButton(photo, "error");
      showToast(`無法準備完整圖片：${error.message}`, "error");
    });
}

function appendUrlParameter(value, key, parameterValue) {
  try {
    const url = new URL(value, location.href);
    url.searchParams.set(key, parameterValue);
    return url.href;
  } catch {
    const separator = String(value).includes("?") ? "&" : "?";
    return `${value}${separator}${encodeURIComponent(key)}=${encodeURIComponent(parameterValue)}`;
  }
}

function photoCopySources(photo) {
  return [photo.thumbnailUrl].filter(Boolean);
}

async function imageBlobToPng(blob) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error("圖片內容為空白");
  if (blob.type === "image/png") return blob;

  let source;
  let width;
  let height;
  let cleanup = () => {};
  try {
    if (typeof createImageBitmap === "function") {
      source = await createImageBitmap(blob);
      width = source.width;
      height = source.height;
      cleanup = () => source.close?.();
    } else {
      const objectUrl = URL.createObjectURL(blob);
      const image = new Image();
      cleanup = () => URL.revokeObjectURL(objectUrl);
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("瀏覽器無法解碼這張圖片"));
        image.src = objectUrl;
      });
      source = image;
      width = image.naturalWidth;
      height = image.naturalHeight;
    }

    if (!width || !height) throw new Error("圖片尺寸無效");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("瀏覽器無法建立圖片轉換區");
    context.drawImage(source, 0, 0, width, height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("無法將圖片轉換為 PNG"))),
        "image/png",
      ),
    );
  } finally {
    cleanup();
  }
}

async function fetchPhotoAsPng(photo) {
  const cached = state.photoPngCache.get(photo.id);
  if (cached) return cached;
  const blob = await fetchDriveBlob(photo.id);
  if (!blob.type.startsWith("image/")) {
    throw new Error(`Google Drive 回傳的內容不是圖片（${blob.type || "未知格式"}）`);
  }
  const pngBlob = await imageBlobToPng(blob);
  cachePhotoPng(photo.id, pngBlob);
  return pngBlob;
}

function setPhotoCopyBusy(photo, busy) {
  state.copyingPhotoId = busy ? photo.id : "";
  updateViewerCopyButton(photo, busy ? "copying" : "ready");
  $$(".photo-copy-action").forEach((button) => {
    button.disabled = busy;
    if (button.dataset.photoId === photo.id) button.textContent = busy ? "處理中" : "複製";
  });
}

function copyCurrentPhoto(photoOverride = null) {
  const photo = photoOverride?.id ? photoOverride : state.viewerPhoto;
  if (!photo || state.copyingPhotoId) return;
  if (!globalThis.isSecureContext || !globalThis.ClipboardItem || !navigator.clipboard?.write) {
    showToast("此環境不支援直接複製圖片，請長按圖片後選擇「拷貝」", "error");
    return;
  }

  const pngBlob = state.photoPngCache.get(photo.id) || (state.viewerPhoto?.id === photo.id ? state.viewerPhotoPngBlob : null);
  if (!(pngBlob instanceof Blob) || !pngBlob.size) {
    showToast("圖片仍在準備中，請等按鈕恢復為「複製」後再按一次", "error");
    return;
  }

  let writePromise;
  try {
    // WebKit 會在 await／fetch 後失去使用者啟用狀態，因此必須在 click 當下立即呼叫 write()。
    const item = new ClipboardItem({ "image/png": pngBlob });
    writePromise = navigator.clipboard.write([item]);
  } catch (error) {
    console.error("DriveDock clipboard start failed", error);
    showToast(`無法啟動圖片複製：${error.message}`, "error");
    return;
  }

  setPhotoCopyBusy(photo, true);
  Promise.resolve(writePromise)
    .then(() => showToast("圖片已複製，可直接貼到支援圖片的 App"))
    .catch((error) => {
      console.error("DriveDock photo copy failed", error);
      const detail = error?.name === "NotAllowedError"
        ? "iOS 未授權這次剪貼簿操作，請確認圖片準備完成後再直接按一次「複製」"
        : error?.message || "請長按圖片後選擇「拷貝」";
      showToast(`無法複製圖片：${detail}`, "error");
    })
    .finally(() => setPhotoCopyBusy(photo, false));
}

function handleViewerCopyClick(event) {
  event.preventDefault();
  copyCurrentPhoto(state.viewerPhoto);
}

function handleViewerDownloadClick(event) {
  event.preventDefault();
  if (state.viewerPhoto) void downloadDriveItem(state.viewerPhoto, event.currentTarget);
}

function handlePaste(event) {
  if ($(".modal-backdrop:not([hidden])") || state.route !== "photos" || isFormTarget(event.target) || !event.clipboardData) return;
  const files = [...event.clipboardData.items]
    .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
    .map((item) => item.getAsFile())
    .filter(Boolean)
    .map((file, index) => {
      const extension = file.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
      const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
      return new File([file], `pasted-${stamp}-${index + 1}.${extension}`, { type: file.type });
    });
  if (!files.length) return;
  event.preventDefault();
  openUpload("photo", files);
  showToast(`已從剪貼簿加入 ${files.length} 張圖片，確認後再上傳`);
}

function handleCopyShortcut(event) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && !$("#photo-viewer").hidden && !isFormTarget(event.target)) {
    event.preventDefault();
    copyCurrentPhoto();
  }
}

function normalizeNote(raw) {
  return {
    id: String(raw.id || uid()),
    title: raw.title || "未命名備註",
    content: raw.content || "",
    createdTime: raw.createdTime || raw.createdAt || new Date().toISOString(),
    modifiedTime: raw.modifiedTime || raw.updatedAt || raw.createdTime || new Date().toISOString(),
    uploader: {
      type: raw.uploader?.type || "anonymous",
      displayName: raw.uploader?.displayName || "訪客",
      ipLabel: raw.uploader?.ipLabel || "—",
    },
    attachments: (raw.attachments || []).map((attachment) => ({
      id: String(attachment.id || uid()),
      name: attachment.name || "附件",
      sizeBytes: Number(attachment.sizeBytes ?? attachment.size ?? 0),
      contentUrl: "",
    })),
    permissions: {
      canEdit: Boolean(raw.permissions?.canEdit ?? raw.canEdit),
      canDelete: Boolean(raw.permissions?.canDelete ?? raw.canDelete),
    },
  };
}

function renderNotes() {
  const notes = [...state.notes].sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));
  const body = $("#note-table-body");
  const fragment = document.createDocumentFragment();
  notes.forEach((note) => {
    const row = make("tr");
    const actionTd = make("td", "note-actions-cell");
    actionTd.dataset.label = "操作";
    const actions = make("div", "note-row-actions");

    const edit = make("button", "row-action");
    edit.append(glyph("pencil"));
    edit.type = "button";
    edit.disabled = !note.permissions.canEdit || state.deletingNoteIds.has(note.id);
    edit.title = edit.disabled && !state.deletingNoteIds.has(note.id)
      ? "只有備註作者或管理員可以編輯"
      : `編輯 ${note.title}`;
    edit.setAttribute("aria-label", edit.title);
    edit.addEventListener("click", () => openNoteModal(note, false));

    const deleting = state.deletingNoteIds.has(note.id);
    const remove = make("button", "row-action note-delete-action", deleting ? "…" : "");
    if (!deleting) remove.append(glyph("trash"));
    remove.type = "button";
    remove.disabled = !note.permissions.canDelete || deleting || !navigator.onLine;
    remove.title = !note.permissions.canDelete
      ? "只有具備刪除權限的使用者可以刪除此備註"
      : deleting
        ? `正在刪除 ${note.title}`
        : `刪除 ${note.title}`;
    remove.setAttribute("aria-label", remove.title);
    remove.addEventListener("click", () => handleDeleteNote(note, remove));

    actions.append(edit, remove);
    actionTd.append(actions);

    const titleTd = make("td");
    titleTd.dataset.label = "標題名稱";
    const title = make("button", "note-title-button");
    title.type = "button";
    title.append(make("strong", "", note.title));
    title.append(make("span", "", note.content.replace(/\s+/g, " ")));
    title.addEventListener("click", () => openNoteModal(note, true));
    titleTd.append(title);

    const uploaderTd = make("td");
    uploaderTd.dataset.label = "上傳者";
    uploaderTd.append(makeUploaderCell(note));

    const timeTd = make("td", "", formatDate(note.createdTime));
    timeTd.dataset.label = "上傳時間";

    const attachmentsTd = make("td");
    attachmentsTd.dataset.label = "附件檔案";
    const links = make("div", "attachment-links");
    if (!note.attachments.length) links.append(make("span", "", "—"));
    note.attachments.forEach((attachment) => {
      const link = make("button", "attachment-link");
      link.type = "button";
      link.title = `下載 ${attachment.name} · ${formatBytes(attachment.sizeBytes)}`;
      link.setAttribute("aria-label", link.title);
      link.disabled = deleting;
      link.append(glyph("download"),nameParts(attachment.name));
      link.addEventListener("click", () => downloadDriveItem(attachment, link));
      links.append(link);
    });
    attachmentsTd.append(links);
    row.append(actionTd, titleTd, uploaderTd, timeTd, attachmentsTd);
    fragment.append(row);
  });
  body.replaceChildren(fragment);
  $("#more-notes").hidden = !state.nextNotes;
  $("#note-count").textContent = String(notes.length);
  const weekAgo = Date.now() - 7 * 86400000;
  $("#note-week-count").textContent = String(notes.filter((note) => new Date(note.createdTime).getTime() >= weekAgo).length);
  $("#note-attachment-count").textContent = String(notes.filter((note) => note.attachments.length > 0).length);
  $("#note-empty").hidden = notes.length > 0;
  $(".note-table").hidden = notes.length === 0;
}

async function handleDeleteNote(note, trigger = null) {
  if (state.noteBusy || !note?.id || state.deletingNoteIds.has(note.id)) return;
  if (!note.permissions?.canDelete) {
    showToast("目前帳戶沒有刪除此備註的權限", "error");
    return;
  }
  if (!navigator.onLine) {
    showToast("目前離線，無法刪除備註", "error");
    return;
  }

  const attachmentMessage = note.attachments.length
    ? `\n此備註的 ${note.attachments.length} 個附件也會一併移到垃圾桶。`
    : "";
  if (!confirm(`確定要刪除備註「${note.title}」嗎？${attachmentMessage}\n可稍後從 Google Drive 垃圾桶復原。`)) return;

  state.deletingNoteIds.add(note.id);
  renderNotes();
  const modalDelete = $("#delete-note-modal");
  if (modalDelete && $("#note-id")?.value === note.id) {
    modalDelete.disabled = true;
    modalDelete.textContent = "刪除中…";
  }
  if (trigger) trigger.disabled = true;

  try {
    let attachmentFailures = 0;
    if (DEMO_MODE) {
      state.notes = state.notes.filter((item) => item.id !== note.id);
    } else {
      const response = await api(`/api/notes/${encodeURIComponent(note.id)}`, { method: "DELETE" });
      attachmentFailures = Number(response.result?.attachmentFailures || 0);
      state.notes = state.notes.filter((item) => item.id !== note.id);
      state.notesLoaded = false;
    }

    if (!$("#note-modal").hidden && $("#note-id").value === note.id) closeModal($("#note-modal"));
    renderNotes();
    if (!DEMO_MODE) await loadNotes(true);
    showToast(
      attachmentFailures
        ? `備註已刪除，但有 ${attachmentFailures} 個附件無法移到垃圾桶`
        : "備註與所屬附件已移到 Google Drive 垃圾桶",
      attachmentFailures ? "error" : "success",
    );
  } catch (error) {
    showToast(`備註刪除失敗：${error.message}`, "error");
  } finally {
    state.deletingNoteIds.delete(note.id);
    if (modalDelete) {
      modalDelete.textContent = "刪除備註";
      const current = state.notes.find((item) => item.id === $("#note-id")?.value);
      modalDelete.disabled = !current?.permissions?.canDelete || !navigator.onLine;
    }
    renderNotes();
  }
}

function openNoteModal(note = null, readOnly = false) {
  if (!note && (!hasDriveSession() || !currentFolderId())) return connectThen("note",()=>openNoteModal());
  state.noteDraftId = uid();
  state.noteModified = note?.modifiedTime || "";
  state.noteRequests = new WeakMap();
  state.noteAttachments = [];
  state.noteExistingAttachments = note ? [...note.attachments] : [];
  $("#note-id").value = note?.id || "";
  $("#note-title-input").value = note?.title || "";
  $("#note-content-input").value = note?.content || "";
  const effectiveReadOnly = Boolean(readOnly && !note?.permissions?.canEdit);
  state.noteReadOnly = effectiveReadOnly;
  $("#note-title-input").disabled = effectiveReadOnly;
  $("#note-content-input").disabled = effectiveReadOnly;
  $("#note-attachment-input").disabled = effectiveReadOnly;
  $(".attachment-picker", $("#note-modal")).hidden = effectiveReadOnly;
  $("#note-form button[type='submit']").hidden = effectiveReadOnly;
  const deleteButton = $("#delete-note-modal");
  deleteButton.hidden = !note;
  deleteButton.disabled = !note?.permissions?.canDelete || !navigator.onLine || state.deletingNoteIds.has(note?.id);
  deleteButton.textContent = state.deletingNoteIds.has(note?.id) ? "刪除中…" : "刪除備註";
  deleteButton.title = note?.permissions?.canDelete ? `刪除 ${note.title}` : "目前帳戶沒有刪除此備註的權限";
  $("#note-modal-title").textContent = note ? (effectiveReadOnly ? "檢視備註" : "編輯備註") : "新增備註";
  renderNoteAttachments();
  openModal("note-modal", effectiveReadOnly ? $("#note-content-input") : $("#note-title-input"));
}

function renderNoteAttachments() {
  const host = $("#note-attachment-list");
  const fragment = document.createDocumentFragment();
  state.noteExistingAttachments.forEach((attachment) => {
    const item = make("div", "attachment-item");
    const info = make("span", "", `⌁ ${attachment.name} · ${formatBytes(attachment.sizeBytes)}`);
    const download = make("button", "row-action row-action-text", "下載");
    download.type = "button";
    download.setAttribute("aria-label", `下載附件 ${attachment.name}`);
    download.addEventListener("click", () => downloadDriveItem(attachment, download));
    item.append(info, download);
    const remove = make("button", "row-action", "×");
    remove.type = "button";
    remove.hidden = state.noteReadOnly;
    remove.setAttribute("aria-label", `移除附件 ${attachment.name}`);
    remove.addEventListener("click", () => {
      state.noteExistingAttachments = state.noteExistingAttachments.filter((entry) => entry.id !== attachment.id);
      renderNoteAttachments();
    });
    item.append(remove);
    fragment.append(item);
  });
  state.noteAttachments.forEach((file, index) => {
    const item = make("div", "attachment-item");
    item.append(make("span", "", `＋ ${file.name} · ${formatBytes(file.size)}`));
    const remove = make("button", "row-action", "×");
    remove.type = "button";
    remove.hidden = state.noteReadOnly;
    remove.setAttribute("aria-label", `移除附件 ${file.name}`);
    remove.addEventListener("click", () => {
      state.noteAttachments.splice(index, 1);
      renderNoteAttachments();
    });
    item.append(remove);
    fragment.append(item);
  });
  host.replaceChildren(fragment);
}

function addNoteAttachments(fileList) {
  const incoming = [...fileList];
  incoming.forEach((file) => {
    if (file.size > CONFIG.MAX_FILE_BYTES) {
      showToast(`${file.name} 超過 500 MB，未加入附件`, "error");
      return;
    }
    if (file.size === 0) {
      showToast(`${file.name} 是空檔案，未加入附件`, "error");
      return;
    }
    if (state.noteAttachments.length + state.noteExistingAttachments.length >= 20) {
      showToast("每則備註最多 20 個附件", "error");
      return;
    }
    state.noteAttachments.push(file);
  });
  $("#note-attachment-input").value = "";
  renderNoteAttachments();
}

async function handleNoteSubmit(event) {
  event.preventDefault();
  if (!hasDriveSession() || !currentFolderId()) {
    return connectThen("saveNote",()=>{ if (!$("#note-modal").hidden) $("#note-form").requestSubmit(); });
  }
  if (state.noteBusy || state.noteReadOnly || state.deletingNoteIds.has($("#note-id").value)) return;
  const id = $("#note-id").value;
  const title = $("#note-title-input").value.trim();
  const content = $("#note-content-input").value.trim();
  if (!title || !content) {
    showToast("請填寫備註標題與內容", "error");
    return;
  }
  const submit = $("#note-form button[type='submit']");
  state.noteBusy = true;
  submit.disabled = true;
  $("#note-form .modal-body").inert = true;
  const formProgress = $("#note-form-progress");
  const progressBar = $(".progress-track span", formProgress);
  try {
    const draftId = state.noteDraftId;
    const attachmentIds = state.noteExistingAttachments.map((item) => item.id);
    if (state.noteAttachments.length) {
      formProgress.hidden = false;
      const total = state.noteAttachments.reduce((sum, file) => sum + file.size, 0);
      let completed = 0;
      for (const file of state.noteAttachments) {
        const job = state.noteRequests.get(file) || {};
        state.noteRequests.set(file,job);
        const uploaded = job.result || await performUpload(file, "noteAttachment", (loaded) => {
          progressBar.style.width = `${Math.min(100, ((completed + loaded) / total) * 100)}%`;
        }, draftId, job);
        job.result = uploaded;
        attachmentIds.push(uploaded.id || uploaded.fileId);
        completed += file.size;
      }
    }

    if (id) {
      await api(`/api/notes/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ title, content, attachmentIds, baseModified:state.noteModified }),
      });
      state.notesLoaded = false;
    } else {
      await api("/api/notes", {
        method: "POST",
        body: JSON.stringify({ draftId, title, content, attachmentIds }),
      });
      state.notesLoaded = false;
    }
    state.noteBusy = false;
    closeModal($("#note-modal"));
    void loadNotes(true);
    showToast(id ? "備註已更新" : "備註已新增");
  } catch (error) {
    showToast(`備註儲存失敗：${error.message}`, "error");
  } finally {
    state.noteBusy = false;
    $("#note-form .modal-body").inert = false;
    submit.disabled = false;
    formProgress.hidden = true;
    progressBar.style.width = "0%";
  }
}

function unresolvedItems() {
  return state.upload.queue.filter(item => item.status !== "done");
}
function clearQueue() {
  if (state.upload.active) return;
  for (const item of state.upload.queue) if (item.session) uploadSessions.delete(item.session.uploadId);
  state.upload.queue = [];
  state.upload.notice = "";
  state.upload.transferredBytes = 0;
  state.upload.speedSamples = [];
  renderUploadQueue();
}

function openUpload(kind = "file", initialFiles = [], promptPicker = false) {
  const u = state.upload;
  if (!hasDriveSession() || !currentFolderId()) return connectThen("upload", () => openUpload(kind,initialFiles));
  if (!u.active && !unresolvedItems().length) clearQueue();
  if (u.queue.length && (u.kind !== kind || u.active)) {
    if (initialFiles.length || u.kind !== kind) showToast("請先完成目前的上傳佇列", "error");
    showQueue();
    return;
  }
  u.kind = kind;
  if (initialFiles.length) addFilesToQueue(initialFiles);
  showQueue();
  if (promptPicker && !u.queue.length) $("#upload-input").click();
}

function showQueue() {
  const photo = state.upload.kind === "photo";
  $("#upload-modal-title").textContent = photo ? "上傳相片" : "上傳檔案";
  $("#upload-destination").textContent = directSettings().folderName || "Google Drive";
  $("#upload-input").accept = photo ? [...PHOTO_MIME_TYPES].join(",") : "";
  $("#upload-picker-help").textContent = "可多選或拖放 · 最多 20 個 · 單檔 " + formatBytes(CONFIG.MAX_FILE_BYTES);
  renderUploadQueue();
  if ($("#upload-modal").hidden) {
    state.upload.opener = document.activeElement;
    openModal("upload-modal",$("#upload-modal .modal-close"));
  }
  syncUploadChip();
}

function addFilesToQueue(fileList) {
  const u = state.upload;
  if (u.active) return;
  const issues = [];
  for (const file of [...fileList]) {
    const duplicate = u.queue.some(({file:prev}) => prev.name === file.name && prev.size === file.size && prev.lastModified === file.lastModified);
    let error = "";
    if (duplicate) error = "重複檔案";
    else if (file.size === 0) error = "檔案是空的";
    else if (file.size > CONFIG.MAX_FILE_BYTES) error = "超過 " + formatBytes(CONFIG.MAX_FILE_BYTES);
    else if (u.kind === "photo" && !PHOTO_MIME_TYPES.has(file.type.toLowerCase())) error = "不支援的圖片格式";
    else if (u.queue.length >= 20) error = "每批最多 20 個";
    if (error) issues.push(file.name + "（" + error + "）");
    else u.queue.push({ file, id:uid(), status:"queued", error:"", uploadedBytes:0 });
  }
  u.notice = issues.length ? "未加入：" + issues.slice(0,3).join("、") + (issues.length > 3 ? " 等 " + issues.length + " 個" : "") : "";
  $("#upload-input").value = "";
  renderUploadQueue();
}

function syncUploadChip() {
  const u = state.upload;
  const chip = $("#resume-upload");
  chip.hidden = !$("#upload-modal").hidden || !unresolvedItems().length;
  const complete = u.queue.length - unresolvedItems().length;
  const label = u.active ? "上傳中" : u.queue.some(item=>item.error) ? "上傳待重試" : "待上傳";
  $("#resume-label").textContent = label + "  " + complete + " / " + u.queue.length + (u.active ? " · " + Math.floor($("#aggregate-progress").value) + "%" : "");
}

function renderUploadQueue() {
  const u = state.upload;
  const remaining = unresolvedItems().length;
  const done = u.queue.length > 0 && !remaining;
  const retry = u.queue.some(item=>item.status === "error");
  const frag = document.createDocumentFragment();
  for (const item of u.queue) {
    const row = make("li","upload-item");
    const copy = make("div","queue-copy");
    const status = make("small");
    const bar = make("progress");
    bar.max = 100;
    bar.setAttribute("aria-label",item.file.name);
    copy.append(nameParts(item.file.name),status,bar);
    item.ui = {row,status,bar};
    row.append(fileMark(item.file.name,item.file.type),copy);
    if (item.status === "done") row.append(glyph("check"));
    else if (!u.active) {
      const remove = make("button","icon-button");
      remove.type = "button";
      remove.setAttribute("aria-label","移除 " + item.file.name);
      remove.append(glyph("close"));
      remove.addEventListener("click",()=>{
        if (u.active) return;
        if (item.session) uploadSessions.delete(item.session.uploadId);
        u.queue = u.queue.filter(it=>it !== item);
        renderUploadQueue();
      });
      row.append(remove);
    }
    frag.append(row);
    paintItem(item);
  }
  $("#upload-queue-body").replaceChildren(frag);
  $("#queue-notice").hidden = !u.notice;
  $("#queue-notice").textContent = u.notice || "";
  $("#queue-count").textContent = u.queue.length + " 個項目 · " + formatBytes(u.queue.reduce((n,it)=>n+it.file.size,0));
  $("#queue-count").parentElement.hidden = !u.queue.length;
  $("#upload-picker").hidden = u.active || u.queue.length >= 20;
  $("#upload-input").disabled = u.active;
  $("#pick-title").textContent = u.queue.length ? "繼續加入" : u.kind === "photo" ? "選擇相片" : "選擇檔案";
  $("#clear-queue").hidden = u.active;
  $("#fold-upload").textContent = u.active ? "收合" : remaining ? "稍後處理" : "關閉";
  $("#fold-upload").hidden = done;
  $("#total-progress-box").hidden = !u.active && !done && !retry;
  const start = $("#start-upload");
  start.disabled = !done && (u.active || !remaining || !navigator.onLine);
  start.textContent = done ? "完成" : u.active ? "上傳中…" : !navigator.onLine ? "等待網路" :
    !hasDriveSession() ? "登入並繼續" : retry ? "重試未完成項目" : remaining ? "開始上傳（" + remaining + "）" : "開始上傳";
  paintTotal();
}
function paintItem(item) {
  if (!item.ui) return;
  const {row,bar,status} = item.ui;
  const percent = Math.min(100,Math.floor(item.uploadedBytes * 100 / item.file.size));
  row.dataset.status = item.status;
  bar.hidden = item.status !== "sending";
  bar.value = percent;
  const labels = { queued:"等待上傳", sending: percent === 100 ? "正在確認…" : percent + "%", done:"已上傳", error:item.error };
  status.textContent = formatBytes(item.file.size) + " · " + labels[item.status];
}
function paintTotal() {
  const u = state.upload;
  const sent = u.queue.reduce((n,it)=>n+it.uploadedBytes,0);
  const total = u.queue.reduce((n,it)=>n+it.file.size,0);
  const complete = u.queue.length - unresolvedItems().length;
  $("#aggregate-text").textContent = "已完成 " + complete + " / " + u.queue.length + " · " + formatBytes(sent);
  $("#aggregate-progress").value = total ? Math.min(complete === u.queue.length ? 100 : 99,sent * 100 / total) : 0;
  $("#upload-speed").textContent = u.active ? formatBytes(u.transferredBytes / Math.max(1,(performance.now()-u.started)/1000)) + "/s" : "";
  syncUploadChip();
}
let progressFrame = 0;
function paintProgress(item,loaded) {
  state.upload.transferredBytes += Math.max(0,loaded-item.uploadedBytes);
  item.uploadedBytes = loaded;
  if (progressFrame) return;
  progressFrame = requestAnimationFrame(()=>{
    progressFrame = 0;
    for (const current of state.upload.queue) if (current.status === "sending") paintItem(current);
    paintTotal();
  });
}

function xhrPutChunk(uploadUrl, blob, start, total, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.timeout = 5 * 60 * 1000;
    xhr.setRequestHeader("Authorization", `Bearer ${state.accessToken}`);
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
    xhr.setRequestHeader("Content-Range", `bytes ${start}-${start + blob.size - 1}/${total}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(start + event.loaded);
    };
    xhr.onerror = () => reject(Object.assign(new Error("網路中斷"), { retryable: true }));
    xhr.ontimeout = () => reject(Object.assign(new Error("上傳逾時"), { retryable: true }));
    xhr.onload = () => {
      if (xhr.status === 308) {
        const range = xhr.getResponseHeader("Range");
        const end = range?.match(/bytes=0-(\d+)/)?.[1];
        resolve({ done: false, nextOffset: end ? Number(end) + 1 : null });
      } else if (xhr.status === 200 || xhr.status === 201) {
        resolve({ done: true, file: xhr.response || null });
      } else {
        const error = Object.assign(new Error(`Drive 上傳回應 ${xhr.status}`), {
          status: xhr.status,
          retryable: xhr.status >= 500 || xhr.status === 429,
        });
        reject(error);
      }
    };
    xhr.send(blob);
  });
}

function queryUploadOffset(uploadUrl, total) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.timeout = 30 * 1000;
    xhr.setRequestHeader("Authorization", `Bearer ${state.accessToken}`);
    xhr.setRequestHeader("Content-Range", `bytes */${total}`);
    xhr.onload = () => {
      if (xhr.status === 308) {
        const range = xhr.getResponseHeader("Range");
        const end = range?.match(/bytes=0-(\d+)/)?.[1];
        resolve(end ? Number(end) + 1 : 0);
      } else if (xhr.status === 200 || xhr.status === 201) resolve(total);
      else reject(Object.assign(new Error(`無法查詢續傳位置 (${xhr.status})`), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error("無法查詢續傳位置"));
    xhr.ontimeout = () => reject(new Error("查詢續傳位置逾時"));
    xhr.send(null);
  });
}

async function uploadFileInChunks(file, session, onProgress) {
  let offset = 0, stalls = 0, high = 0, probe = Boolean(session.started);
  const chunkSize = Number(session.chunkSizeBytes) || CONFIG.UPLOAD_CHUNK_BYTES;
  session.started = true;
  while (true) {
    if (!hasDriveSession() && deviceRecord()) await restoreDevice();
    if (!hasDriveSession()) throw makeApiError("請重新登入後繼續",401);
    if (!navigator.onLine) throw new Error("網路已中斷，連線後可重試");
    try {
      let next;
      if (probe) {
        next = await queryUploadOffset(session.uploadUrl,file.size);
        if (next === file.size) return;
        probe = false;
      } else {
        const chunk = file.slice(offset,Math.min(file.size,offset+chunkSize),file.type || "application/octet-stream");
        const result = await xhrPutChunk(session.uploadUrl,chunk,offset,file.size,onProgress);
        if (result.done) return;
        next = result.nextOffset;
        if (next === null || next === file.size) { probe = true; continue; }
      }
      if (!Number.isSafeInteger(next) || next < 0 || next >= file.size) throw new Error("無法確認續傳位置");
      offset = next;
      onProgress(offset);
      if (offset > high) { high = offset; stalls = 0; continue; }
      if (++stalls > 3) throw new Error("上傳沒有進展，請稍後重試");
    } catch (error) {
      if (error.status === 401) {
        if (!session.renewed && deviceRecord() && await restoreDevice(true)) { session.renewed = true; probe = true; continue; }
        expireDriveAuthorization();
      }
      if (!(error.retryable || error.status >= 500 || error.status === 429) || ++stalls > 3) throw error;
      probe = true;
    }
    await wait(500 * 2 ** (stalls - 1) + Math.random()*200);
  }
}

async function performUpload(file, kind, onProgress = () => {}, noteId = "", item = {}) {
  if (!item.session) {
    item.session = await createResumableSession({name:file.name,sizeBytes:file.size,mimeType:file.type,kind,noteId});
  }
  const session = item.session;
  try {
    if (!session.uploaded) {
      await uploadFileInChunks(file,session,onProgress);
      session.uploaded = true;
      onProgress(file.size);
    }
    const result = await finalizeResumableSession(session.uploadId);
    item.session = null;
    return result;
  } catch (error) {
    if ([404,410].includes(error.status) && !session.uploaded) {
      uploadSessions.delete(session.uploadId);
      item.session = null;
      throw new Error("續傳已過期，重試將重新上傳");
    }
    throw error;
  }
}

async function startUpload() {
  const u = state.upload;
  if (u.active || !navigator.onLine) return;
  const todo = unresolvedItems();
  if (!todo.length) { closeModal("upload-modal"); clearQueue(); return; }
  if (!hasDriveSession()) return connectThen("upload",()=>{ if (unresolvedItems().length) void startUpload(); });
  if (!currentFolderId()) return connectionSettings();
  u.active = true;
  u.transferredBytes = 0;
  u.started = performance.now();
  u.notice = "";
  window.addEventListener("beforeunload", preventUploadExit);
  renderUploadQueue();
  let successes = 0;
  try {
    for (const item of todo) {
      item.status = "sending";
      item.error = "";
      paintItem(item);
      try {
        const result = await performUpload(item.file,u.kind,n=>paintProgress(item,n),"",item);
        item.status = "done";
        item.uploadedBytes = item.file.size;
        const route = u.kind === "photo" ? "photos" : "files";
        state[route] = [result, ...state[route].filter(r=>r.id!==result.id)];
        state[route+"Loaded"] = false;
        successes++;
      } catch (error) {
        item.status = "error";
        item.error = error.status === 401 ? "請重新登入後繼續" : error.status === 403 ? "請檢查資料夾權限或雲端容量" : error.message;
        if (!navigator.onLine || error.status === 401) break;
      } finally {
        paintItem(item);
        paintTotal();
      }
    }
  } finally {
    u.active = false;
    window.removeEventListener("beforeunload",preventUploadExit);
    const remaining = unresolvedItems().length;
    if (remaining) u.notice = remaining + " 個項目尚未完成。重試會略過已上傳的檔案。";
    renderUploadQueue();
    if (successes) {
      const route = u.kind === "photo" ? "photos" : "files";
      renderViews[route]();
      void loadCollection(route,true);
    }
    if ($("#upload-modal").hidden) {
      showToast(remaining ? u.notice : "已上傳 " + u.queue.length + " 個項目",remaining ? "error" : "success");
      if (!remaining) clearQueue();
    }
  }
}

function preventUploadExit(event) {
  if (!state.upload.active) return;
  event.preventDefault();
  event.returnValue = "";
}

const SETTING_LABELS = {
  drive: "Drive API",
  upload: "上傳規則",
  auth: "帳戶登入",
  privacy: "權限隱私",
  appearance: "介面 PWA",
  version: "版本資訊",
};

function validSettingOrder() {
  const stored = readLocalJson("drivedock_setting_order", DEFAULT_SETTING_ORDER);
  if (!Array.isArray(stored)) return [...DEFAULT_SETTING_ORDER];
  const valid = stored.filter((id) => DEFAULT_SETTING_ORDER.includes(id));
  return valid.length === DEFAULT_SETTING_ORDER.length ? valid : [...DEFAULT_SETTING_ORDER];
}

function persistSettingOrder(order) {
  localStorage.setItem("drivedock_setting_order", JSON.stringify(order));
}

function reorderSettingsDom(order) {
  const stack = $("#settings-stack");
  order.forEach((id, index) => {
    const card = $(`[data-setting-id="${id}"]`, stack);
    if (!card) return;
    $(".setting-index", card).textContent = String(index + 1).padStart(2, "0");
    stack.append(card);
  });
}

function renderSettingsOrder() {
  const order = validSettingOrder();
  reorderSettingsDom(order);
  const host = $("#settings-order");
  const fragment = document.createDocumentFragment();
  order.forEach((id, index) => {
    const chip = make("div", "order-chip");
    chip.draggable = true;
    chip.dataset.settingId = id;
    chip.append(make("span", "", SETTING_LABELS[id]));
    const up = make("button", "", "↑");
    up.type = "button";
    up.disabled = index === 0;
    up.setAttribute("aria-label", `將${SETTING_LABELS[id]}上移`);
    up.addEventListener("click", () => {
      const next = validSettingOrder();
      const current = next.indexOf(id);
      [next[current - 1], next[current]] = [next[current], next[current - 1]];
      persistSettingOrder(next);
      renderSettingsOrder();
    });
    const down = make("button", "", "↓");
    down.type = "button";
    down.disabled = index === order.length - 1;
    down.setAttribute("aria-label", `將${SETTING_LABELS[id]}下移`);
    down.addEventListener("click", () => {
      const next = validSettingOrder();
      const current = next.indexOf(id);
      [next[current], next[current + 1]] = [next[current + 1], next[current]];
      persistSettingOrder(next);
      renderSettingsOrder();
    });
    chip.append(up, down);
    chip.addEventListener("dragstart", () => {
      state.draggedSetting = id;
      chip.classList.add("is-dragging");
    });
    chip.addEventListener("dragend", () => {
      chip.classList.remove("is-dragging");
      delete state.draggedSetting;
      $$(".is-drag-target", host).forEach((node) => node.classList.remove("is-drag-target"));
    });
    chip.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (state.draggedSetting && state.draggedSetting !== id) chip.classList.add("is-drag-target");
    });
    chip.addEventListener("dragleave", () => chip.classList.remove("is-drag-target"));
    chip.addEventListener("drop", (event) => {
      event.preventDefault();
      const next = validSettingOrder();
      const from = next.indexOf(state.draggedSetting);
      const to = next.indexOf(id);
      if (from >= 0 && to >= 0 && from !== to) {
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        persistSettingOrder(next);
        renderSettingsOrder();
      }
    });
    fragment.append(chip);
  });
  host.replaceChildren(fragment);
}

function makeStatusRow(label, value) {
  const row = make("div");
  row.append(make("span", "", label), make("strong", "", value));
  return row;
}

function normalizeAdminSettings(raw = {}) {
  return {
    revision: 1,
    googleClientId: normalizeGoogleClientId(raw.googleClientId),
    folderInput: normalizeFolderInput(raw.folderInput || raw.folderId || raw.folderName),
    folderId: String(raw.folderId || "").trim(),
    folderName: String(raw.folderName || "").trim(),
    folderWebViewLink: String(raw.folderWebViewLink || "").trim(),
    driveId: String(raw.driveId || "").trim(),
    setupRequired: Boolean(raw.setupRequired),
    storageLocked: false,
  };
}

function setSetupFieldError(input, errorNode, message = "") {
  if (!input || !errorNode) return;
  const invalid = Boolean(message);
  input.setAttribute("aria-invalid", String(invalid));
  errorNode.textContent = message;
  errorNode.hidden = !invalid;
}

function clearGoogleSetupErrors() {
  setSetupFieldError($("#setup-client-id"), $("#setup-client-id-error"));
  setSetupFieldError($("#setup-folder-input"), $("#setup-folder-error"));
}

function validateGoogleSetup({ requireFolder = true } = {}) {
  clearGoogleSetupErrors();
  const clientInput = $("#setup-client-id");
  const folderInputNode = $("#setup-folder-input");
  const googleClientId = normalizeGoogleClientId(clientInput.value);
  const folderInput = normalizeFolderInput(folderInputNode.value);
  let firstInvalid = null;

  if (!isValidGoogleClientId(googleClientId)) {
    setSetupFieldError(clientInput, $("#setup-client-id-error"), "請輸入完整的 Google OAuth Web Client ID（結尾為 .apps.googleusercontent.com）。");
    firstInvalid = clientInput;
  }
  if (requireFolder && !folderInput) {
    setSetupFieldError(folderInputNode, $("#setup-folder-error"), "請輸入 Google Drive Folder ID、資料夾網址或名稱。");
    firstInvalid ||= folderInputNode;
  } else if (requireFolder && /^https?:\/\//i.test(folderInput) && !extractFolderId(folderInput)) {
    setSetupFieldError(folderInputNode, $("#setup-folder-error"), "請貼上有效的 Google Drive 資料夾網址。");
    firstInvalid ||= folderInputNode;
  } else if (requireFolder && !extractFolderId(folderInput) && (/[\p{Cc}\\/]/u.test(folderInput) || folderInput.length > 200)) {
    setSetupFieldError(folderInputNode, $("#setup-folder-error"), "資料夾名稱格式不正確。");
    firstInvalid ||= folderInputNode;
  }

  firstInvalid?.focus();
  return firstInvalid ? null : { googleClientId, folderInput };
}

function setGoogleSetupFeedback(stateName, label) {
  state.googleSetupFeedback = label ? { state: stateName, label } : null;
  const badge = $("#google-setup-state");
  if (!badge || !label) return;
  badge.dataset.state = stateName;
  badge.textContent = label;
}

function renderGoogleSetup() {
  const card = $("#google-setup-card");
  if (!card) return;
  const settings = state.adminSettings || normalizeAdminSettings({
    googleClientId: directSettings().googleClientId,
    folderInput: directSettings().folderInput,
    folderId: directSettings().folderId,
    folderName: directSettings().folderName,
    setupRequired: !directSettings().folderId,
  });
  const clientInput = $("#setup-client-id");
  const folderInput = $("#setup-folder-input");
  const saveButton = $("#save-google-setup");
  saveButton.hidden = !hasDriveSession();
  const loginButton = $("#bootstrap-google-login");
  const adminNote = $("#setup-admin-note");
  const online = navigator.onLine;

  $("#google-setup-form").setAttribute("aria-busy", String(state.googleSetupBusy));
  card.classList.toggle("is-admin", Boolean(state.user));
  card.classList.remove("is-readonly");
  if (!settings.googleClientId || !settings.folderId) $("#connection-settings").open = true;
  clientInput.disabled = state.googleSetupBusy;
  folderInput.disabled = state.googleSetupBusy;
  const identityLoading = state.googleIdentityStatus === "loading" && !isGoogleIdentityReady();
  saveButton.disabled = state.googleSetupBusy || !state.user || !online;
  loginButton.hidden = hasDriveSession();
  loginButton.disabled = state.googleSetupBusy || identityLoading || !online;
  loginButton.textContent = identityLoading
    ? "正在載入 Google…"
    : state.user
      ? "恢復 Google 連線"
      : "儲存設定並登入";
  loginButton.title = googleIdentityStatusLabel();
  saveButton.textContent = "驗證並儲存";

  if (!state.googleSetupDirty) {
    clientInput.value = settings.googleClientId || state.googleClientId || "";
    folderInput.value = settings.folderInput || settings.folderId || settings.folderName || "";
  }

  if (!online) {
    adminNote.textContent = "目前離線；恢復網路後才能登入及驗證 Google Drive 資料夾。";
  } else if (!state.user) {
    adminNote.textContent = "請填入 Client ID 與 Folder ID／資料夾網址，再按「儲存設定並登入」。";
  } else if (!hasDriveSession()) {
    adminNote.textContent = `已記住 ${state.user.name}；請按「恢復 Google 連線」重新授權。`;
  } else if (!settings.folderId) {
    adminNote.textContent = "Google 已授權。請按「驗證並儲存」，確認目前帳戶可讀寫此資料夾。";
  } else {
    adminNote.textContent = `目前由 ${state.user.name} 連線 Google Drive，檔案會儲存於指定資料夾。`;
  }

  $("#setup-folder-result").textContent = settings.folderName || (settings.folderId ? "已設定 Google Drive 資料夾" : "尚未設定");
  $("#setup-folder-id").textContent = settings.folderId
    ? `資料夾 ID：${maskDriveId(settings.folderId)}`
    : "可輸入 Folder ID、完整資料夾網址，或輸入名稱讓程式搜尋／建立。";

  $("#copy-storage-id").hidden = !settings.folderId;

  let badgeState = settings.folderId ? "success" : "idle";
  let badgeLabel = settings.folderId ? (hasDriveSession() ? "已連線" : state.user ? "已記住" : "待登入") : "待設定";
  if (state.googleSetupBusy) {
    badgeState = "checking";
    badgeLabel = "處理中";
  } else if (state.googleSetupFeedback) {
    badgeState = state.googleSetupFeedback.state;
    badgeLabel = state.googleSetupFeedback.label;
  }
  const badge = $("#google-setup-state");
  badge.dataset.state = badgeState;
  badge.textContent = badgeLabel;
}

function renderSettings() {
  renderSettingsOrder();
  const config = state.apiConfig || {};
  const settings = state.adminSettings || normalizeAdminSettings({
    googleClientId: directSettings().googleClientId,
    folderInput: directSettings().folderInput,
    folderId: directSettings().folderId,
    folderName: directSettings().folderName,
    setupRequired: !directSettings().folderId,
  });
  const driveStatus = $("#drive-status-list");
  driveStatus.replaceChildren(
    makeStatusRow("連線架構", "直接連線 Google Drive"),
    makeStatusRow("Google 帳戶", state.user?.email || "尚未授權"),
    makeStatusRow("目標資料夾", settings.folderName || "尚未設定"),
    ...(settings.folderId ? [makeStatusRow("資料夾 ID", maskDriveId(settings.folderId))] : []),
    makeStatusRow("分段大小", formatBytes(CONFIG.UPLOAD_CHUNK_BYTES, 0)),
  );
  $("#drive-setting-state").textContent = hasDriveSession() && settings.folderId ? "已連線" : settings.folderId ? "待登入" : "待設定";

  const privacy = $("#privacy-status-list");
  privacy.replaceChildren(
    makeStatusRow("API 基礎網址", "不需要"),
    makeStatusRow("Client Secret", "不使用、不可填入前端"),
    makeStatusRow("登入保持", "記住帳號與短效權杖；逾期時請重新授權"),
    makeStatusRow("檔案權限", "依登入帳戶的 Google Drive 權限"),
  );
  $("#auth-setting-state").textContent = hasDriveSession() ? "已授權" : state.user ? "已記住" : "未登入";
  $("#overview-drive").textContent = hasDriveSession() && settings.folderId ? "已連線" : settings.folderId ? (state.user ? "待恢復" : "待登入") : "待設定";
  $("#overview-auth").textContent = hasDriveSession() ? "已授權" : state.user ? "已記住" : "未登入";
  renderVersionInfo();
  $("#scan-storage").disabled = !hasDriveSession() || !settings.folderId || !navigator.onLine;
  $("#cleanup-storage").disabled = !hasDriveSession() || !settings.folderId || !navigator.onLine;
  renderGoogleSetup();
}

async function loadAdminSettings() {
  state.adminSettings = normalizeAdminSettings(await api("/api/admin/settings"));
  if (state.adminSettings.googleClientId) state.googleClientId = state.adminSettings.googleClientId;
  state.googleSetupDirty = false;
  renderSettings();
  return state.adminSettings;
}

async function scanStorageCandidates(notify = true) {
  const label = $("#storage-cleanup-result");
  if (!hasDriveSession() || !currentFolderId()) {
    showToast("請先登入 Google 並設定 Drive 資料夾", "error");
    return null;
  }
  try {
    const result = await api("/api/admin/storage");
    label.textContent = result.candidates.length
      ? `找到 ${result.candidates.length} 筆，共 ${formatBytes(result.totalBytes)}；可清理 7 天前資料。`
      : "沒有 7 天前未完成的上傳。";
    if (notify) showToast(result.candidates.length ? `找到 ${result.candidates.length} 筆待整理資料` : "Drive 儲存狀態正常");
    return result;
  } catch (error) {
    label.textContent = `檢查失敗：${error.message}`;
    showToast(`無法檢查 Drive 儲存狀態：${error.message}`, "error");
    return null;
  }
}

async function cleanupStorageCandidates() {
  if (!hasDriveSession() || !currentFolderId()) return;
  if (!confirm("確定要把 7 天前未完成的上傳移到 Google Drive 垃圾桶嗎？")) return;
  try {
    const result = await api("/api/admin/storage/cleanup", {
      method: "POST",
      body: JSON.stringify({ olderThanHours: 168 }),
    });
    const success = (result.results || []).filter((item) => item.success).length;
    showToast(`已清理 ${success} 筆 Drive 資料`);
    await scanStorageCandidates(false);
  } catch (error) {
    showToast(`清理失敗：${error.message}`, "error");
  }
}

async function loadPublicConfig() {
  state.apiConfig = await api("/api/config");
  const clientId = normalizeGoogleClientId(state.apiConfig.googleClientId);
  if (clientId) state.googleClientId = clientId;
  setSyncStatus(hasDriveSession() ? (currentFolderId() ? "Drive 已連線" : "請設定 Drive 資料夾") : "請登入 Google", hasDriveSession() ? "online" : "offline");
  renderSettings();
}

function bootstrapGoogleLogin() {
  if (!canSwitch()) return;
  const values = validateGoogleSetup({ requireFolder: true });
  if (!values) return;
  if (values.googleClientId !== state.googleClientId) {
    stopAutoSession();
    clearPersistedAuth();
    state.user = null;
  }
  if (values.googleClientId !== state.googleClientId || values.folderInput !== directSettings().folderInput) resetWorkspace();
  saveDirectSettings({
    googleClientId: values.googleClientId,
    folderInput: values.folderInput,
    folderId: "",
    folderName: "",
  });
  state.googleClientId = values.googleClientId;
  state.pendingFolderInput = values.folderInput;
  state.googleSetupDirty = false;
  state.adminSettings = normalizeAdminSettings({
    googleClientId: values.googleClientId,
    folderInput: values.folderInput,
    folderId: "",
    setupRequired: true,
  });
  initializeGoogleSignIn(0, true);
  requestGoogleSignIn();
  renderSettings();
}

async function saveGoogleSetup(event) {
  event?.preventDefault?.();
  if (!canSwitch()) return;
  const values = validateGoogleSetup({ requireFolder: true });
  if (!values) return;
  if (values.googleClientId !== state.googleClientId) {
    stopAutoSession();
    expireDriveAuthorization();
    clearPersistedAuth();
  }
  if (!state.user || !hasDriveSession()) {
    bootstrapGoogleLogin();
    return;
  }
  state.googleSetupBusy = true;
  setGoogleSetupFeedback("checking", "驗證中");
  renderGoogleSetup();
  try {
    const result = await api("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(values),
    });
    state.adminSettings = normalizeAdminSettings(result);
    state.googleClientId = result.googleClientId;
    state.apiConfig = {
      ...(state.apiConfig || {}),
      googleClientId: result.googleClientId,
      folderName: result.folderName,
      driveConfigured: true,
      setupRequired: false,
    };
    state.googleSetupDirty = false;
    state.pendingFolderInput = "";
    clearGoogleSetupErrors();
    setGoogleSetupFeedback("success", "已連接");
    resetWorkspace();
    location.hash = "#files";
    showToast(`已連接「${result.folderName}」`);
  } catch (error) {
    setGoogleSetupFeedback("error", "驗證失敗");
    showToast(`無法儲存 Google Drive 設定：${error.message}`, "error");
  } finally {
    state.googleSetupBusy = false;
    renderSettings();
  }
}

function openModal(id, focusTarget = null) {
  const backdrop = typeof id === "string" ? document.getElementById(id) : id;
  if (!backdrop) return;
  state.lastModalFocus = document.activeElement;
  backdrop.hidden = false;
  document.body.classList.add("modal-open");
  requestAnimationFrame(() => {
    (focusTarget || $("button, input, textarea, [tabindex='0']", backdrop))?.focus?.();
  });
}

function closeModal(target) {
  const backdrop = typeof target === "string" ? document.getElementById(target) : target?.closest?.(".modal-backdrop") || target;
  if (!backdrop || backdrop.hidden) return;
  if (backdrop.id === "note-modal" && state.noteBusy || backdrop.id === "rename-modal" && state.renameBusy) return;
  backdrop.hidden = true;
  if (backdrop.id === "upload-modal") {
    if (!state.upload.active && !unresolvedItems().length) clearQueue();
    syncUploadChip();
  }
  if (!$(".modal-backdrop:not([hidden])")) document.body.classList.remove("modal-open");
  if (backdrop.id === "photo-viewer") {
    state.viewerPhoto = null;
    state.viewerPhotoPngBlob = null;
    if (state.photoObjectUrl) URL.revokeObjectURL(state.photoObjectUrl);
    state.photoObjectUrl = "";
    $("#photo-viewer-image").removeAttribute("src");
  }
  const focus = state.upload.opener || state.lastModalFocus;
  state.upload.opener = null;
  focus?.focus?.({preventScroll:true});
}

function trapModalFocus(event) {
  if (event.key !== "Tab") return;
  const modal = event.currentTarget;
  const focusable = $$('button:not(:disabled):not([hidden]), a[href], input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])', modal)
    .filter((node) => node.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function showToast(message, type = "success") {
  $$(".toast", $("#toast-region")).forEach((entry) => {
    if (entry.dataset.message === message && entry.dataset.type === type) entry.remove();
  });
  const toast = make("div", `toast${type === "error" ? " is-error" : ""}`);
  toast.dataset.message = message;
  toast.dataset.type = type;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.append(make("span", "toast-icon", type === "error" ? "!" : "✓"));
  toast.append(make("span", "", message));
  const close = make("button", "", "×");
  close.type = "button";
  close.setAttribute("aria-label", "關閉通知");
  close.addEventListener("click", () => toast.remove());
  toast.append(close);
  $("#toast-region").append(toast);
  setTimeout(() => toast.remove(), type === "error" ? 6500 : 4200);
}

async function installApp() {
  if (!state.installPrompt) {
    showToast("iPhone/iPad 請用分享選單的「加入主畫面」；桌面或 Android 請使用瀏覽器安裝按鈕");
    return;
  }
  state.installPrompt.prompt();
  await state.installPrompt.userChoice;
  state.installPrompt = null;
  $("#install-button").hidden = true;
}

function wireDropTarget(target, onFiles) {
  ["dragenter", "dragover"].forEach((type) =>
    target.addEventListener(type, (event) => {
      event.preventDefault();
      target.classList.add("is-dragging");
    }),
  );
  ["dragleave", "drop"].forEach((type) =>
    target.addEventListener(type, (event) => {
      event.preventDefault();
      target.classList.remove("is-dragging");
    }),
  );
  target.addEventListener("drop", (event) => onFiles(event.dataTransfer?.files || []));
}

function initializeEvents() {
  $("#auto-login").addEventListener("change",event=>{
    const enabled = event.currentTarget.checked;
    localStorage.setItem(AUTO_KEY,JSON.stringify(enabled));
    if (!enabled) {
      stopAutoSession();
      clearPersistedAuth();
      if (!hasDriveSession()) { state.user = null; state.profileOnly = false; resetWorkspace(); }
    } else if (hasDriveSession()) {
      localStorage.removeItem(BLOCK_KEY);
      persistAuthSession();
      if (service && canSwitch()) void requestGoogleSignIn();
    }
    renderAccount();
    renderFileSurface();
  });
  $("#enable-device").addEventListener("click",()=>{if (canSwitch()) void requestGoogleSignIn();});
  window.addEventListener("storage",event=>{
    if (event.key === BLOCK_KEY && event.newValue === "1" || event.key === null ||
        event.key === AUTH_SESSION_KEY && event.newValue && state.user?.id && readPersistedAuth()?.user?.id !== state.user.id) {
      generation++;
      clearTimeout(renewalTimer);
      state.authRequestInFlight = false;
      state.accessToken = "";
      state.tokenExpiresAt = 0;
      state.user = null;
      state.canManage = false;
      state.profileOnly = false;
      resetWorkspace();
      renderAccount();
      updateOnlineStatus();
      renderSettings();
    }
  });
  $$("[data-icon]").forEach(span => span.replaceWith(glyph(span.dataset.icon)));
  $("#site-origin").textContent = location.origin;
  $("#copy-storage-id").addEventListener("click",async () => {
    try {
      await navigator.clipboard.writeText(currentFolderId());
      showToast("已複製資料夾 ID");
    } catch { window.prompt("複製資料夾 ID",currentFolderId()); }
  });
  $("#copy-origin").addEventListener("click",async ()=>{
    try { await navigator.clipboard.writeText(location.origin); showToast("已複製 JavaScript 來源"); }
    catch { window.getSelection()?.selectAllChildren($("#site-origin")); showToast("請複製選取的網址"); }
  });
  $("#toggle-file-selection").addEventListener("click", () => {
    if (!$("#page-files").classList.toggle("is-selecting")) state.selectedFiles.clear();
    syncSelection();
  });
  $("#mobile-select-all").addEventListener("change", selectResults);
  $$("[data-route-link]").forEach(link=>link.addEventListener("click",()=>{
    if (link.dataset.routeLink === state.route) $("#main-content").scrollTo({top:0,behavior:"instant"});
  }));
  $("#more-files").addEventListener("click",()=>{ state.fileLimit += 50; renderFiles(); });
  $("#more-photos").addEventListener("click",()=>{ state.photoLimit += 36; renderPhotos(); });
  $("#more-notes").addEventListener("click",()=>{ if (!state.loading.notes) void loadCollection("notes",true,true); });
  $("#close-download").addEventListener("click",clearTransfer);
  $("#download-retry").addEventListener("click",()=>{ if (transfer) void downloadDriveItem(transfer.item); });
  $("#resume-upload").addEventListener("click",showQueue);
  $("#empty-action").addEventListener("click",()=>{
    if (state.errors.files || !navigator.onLine) void loadFiles(true);
    else if (state.fileSearch || state.fileFilter !== "all") clearFilters();
    else openUpload("file",[],true);
  });
  $$("[data-kind]").forEach(button=>button.addEventListener("click",()=>{
    if (state.fileFilter === button.dataset.kind) return;
    state.fileFilter = button.dataset.kind;
    resetResults();
  }));
  document.addEventListener("keydown",event=>{
    if (state.route === "files" && event.key === "/" && !isFormTarget(event.target) && !$(".modal-backdrop:not([hidden])")) {
      event.preventDefault();
      $("#file-search").focus();
    }
  });
  $("#mobile-file-sort").addEventListener("change", (event) => {
    const [key, direction] = event.target.value.split(":");
    if (!FILE_COLUMNS[key] || !["asc", "desc"].includes(direction)) return;
    state.sort = { key, direction };
    localStorage.setItem("drivedock_file_sort", JSON.stringify(state.sort));
    renderFiles();
  });
  $("#settings-account-action").addEventListener("click", () => {
    if (hasDriveSession()) { void signOut(); return; }
    $("#connection-settings").open = true;
    if (!$("#setup-client-id").value) { $("#setup-client-id").focus(); return; }
    if (state.googleSetupDirty || !state.googleClientId || !directSettings().folderInput) { bootstrapGoogleLogin(); return; }
    requestGoogleSignIn();
  });
  window.addEventListener("hashchange", applyRoute);
  window.addEventListener("online", () => {
    updateOnlineStatus();
    renderUploadQueue();
    renderVersionInfo();
    void checkForAppUpdate({ manual: false, autoApply: true });
    void resumeApp(true);
    void loadGoogleIdentityServices({forceReload:state.googleIdentityStatus==="error"}).then(tryProfileLogin).catch(()=>{});
    showToast("網路已恢復");
  });
  window.addEventListener("offline", () => {
    updateOnlineStatus();
    renderUploadQueue();
    renderVersionInfo();
    renderFileSurface();
    syncSelection();
    showToast("目前離線，上傳與管理功能已暫停", "error");
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    $("#install-button").hidden = false;
  });
  document.addEventListener("paste", handlePaste);
  document.addEventListener("keydown", handleCopyShortcut);
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) clearTimeout(renewalTimer);
    else { void resumeApp(); void tryProfileLogin(); }
  });
  window.addEventListener("pageshow",event=>{ if (event.persisted) void resumeApp(true); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const open = $(".modal-backdrop:not([hidden])");
      if (open) closeModal(open);
      closeAccountMenu();
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#account-button, #account-menu")) closeAccountMenu();
  });

  $("#theme-toggle").addEventListener("click", toggleTheme);
  $("#setting-theme-toggle").addEventListener("click", toggleTheme);
  $("#account-button").addEventListener("click", (event) => {
    event.stopPropagation();
    toggleAccountMenu();
  });
  $("#google-signin").addEventListener("click", () => connectThen("login",()=>loadCurrent()));
  $("#google-signout").addEventListener("click", signOut);
  $("#install-button").addEventListener("click", installApp);
  $("#setting-install").addEventListener("click", installApp);
  $("#check-update").addEventListener("click", () => checkForAppUpdate({ manual: true, autoApply: false }));
  $("#apply-update").addEventListener("click", () => applyAppUpdate({ automatic: false }));
  $("#auto-update-toggle").addEventListener("change", (event) => {
    state.version.autoUpdate = event.target.checked;
    localStorage.setItem("drivedock_auto_update", JSON.stringify(state.version.autoUpdate));
    renderVersionInfo();
    showToast(state.version.autoUpdate ? "已開啟自動更新" : "已改為手動更新");
    if (state.version.autoUpdate && state.version.updateAvailable) void applyAppUpdate({ automatic: true });
  });
  $$('[data-setting-target]').forEach((button) => {
    button.addEventListener("click", () => {
      if (["drive","auth"].includes(button.dataset.settingTarget)) return connectionSettings();
      const card = $("[data-setting-id='" + button.dataset.settingTarget + "']");
      if (!card) return;
      card.open = true;
      let parent = card.parentElement;
      while (parent) { if (parent.tagName === "DETAILS") parent.open = true; parent = parent.parentElement; }
      card.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => card.querySelector("summary")?.focus({ preventScroll: true }), 280);
    });
  });

  $$("[data-open-upload]").forEach(button=>button.addEventListener("click",()=>openUpload(button.dataset.openUpload,[],true)));
  $("#shelf-action").addEventListener("click",()=>{
    if ($("#page-files").classList.contains("welcome")) connectThen("connect",()=>loadCurrent());
    else openUpload("file",[],true);
  });
  $("#upload-picker").addEventListener("click",()=>$("#upload-input").click());
  wireDropTarget($("#file-dropzone"),files=>{ if (files.length) openUpload("file",[...files]); });
  wireDropTarget($("#upload-picker"),addFilesToQueue);
  for (const type of ["dragover","drop"]) document.addEventListener(type,event=>{
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    if (type !== "drop" || event.target.closest("#upload-picker,#file-dropzone")) return;
    const files = [...event.dataTransfer.files];
    if (!files.length) return;
    if (!$("#upload-modal").hidden) addFilesToQueue(files);
    else if (!$(".modal-backdrop:not([hidden])") && ["files","photos"].includes(state.route)) openUpload(state.route==="photos"?"photo":"file",files);
  });
  $("#upload-input").addEventListener("change",event=>addFilesToQueue(event.target.files));
  $("#clear-queue").addEventListener("click",clearQueue);
  $("#start-upload").addEventListener("click", startUpload);

  let searchFrame;
  $("#file-search").addEventListener("input",event=>{
    state.fileSearch = event.target.value;
    clearFileSelection();
    cancelAnimationFrame(searchFrame);
    searchFrame = requestAnimationFrame(resetResults);
  });
  $("#refresh-files").addEventListener("click", () => hasDriveSession() ? loadFiles(true) : connectThen("refresh",()=>loadCurrent()));
  $("#zip-files").addEventListener("click", () => packageSelectedAsZip("files"));
  $("#delete-files").addEventListener("click", deleteSelectedFiles);
  $("#rename-form").addEventListener("submit", handleRename);

  $("#add-note").addEventListener("click", () => openNoteModal());
  $("#refresh-notes").addEventListener("click", () => hasDriveSession() ? loadNotes(true) : connectThen("refresh",()=>loadCurrent()));
  $("#note-form").addEventListener("submit", handleNoteSubmit);
  $("#delete-note-modal").addEventListener("click", () => {
    const note = state.notes.find((item) => item.id === $("#note-id").value);
    if (note) handleDeleteNote(note, $("#delete-note-modal"));
  });
  $("#note-attachment-input").addEventListener("change", (event) => addNoteAttachments(event.target.files));

  $("#refresh-photos").addEventListener("click", () => hasDriveSession() ? loadPhotos(true) : connectThen("refresh",()=>loadCurrent()));
  $("#zip-photos").addEventListener("click", () => packageSelectedAsZip("photos"));
  $("#delete-photos").addEventListener("click", deleteSelectedPhotos);
  $("#download-photo").addEventListener("click", handleViewerDownloadClick);
  $("#copy-photo").addEventListener("click", handleViewerCopyClick);
  $$('[data-photo-filter]').forEach((button) =>
    button.addEventListener("click", () => {
      state.selectedPhotos.clear();
      state.photoLimit = 36;
      state.photoFilter = button.dataset.photoFilter;
      $$('[data-photo-filter]').forEach((entry) => entry.classList.toggle("is-active", entry === button));
      renderPhotos();
    }),
  );

  $("#google-setup-form").addEventListener("submit", saveGoogleSetup);
  $("#bootstrap-google-login").addEventListener("click", bootstrapGoogleLogin);
  [$("#setup-client-id"), $("#setup-folder-input")].forEach((input) => {
    input.addEventListener("input", () => {
      state.googleSetupDirty = true;
      setGoogleSetupFeedback("checking", "尚未儲存");
      if (input.id === "setup-client-id") setSetupFieldError(input, $("#setup-client-id-error"));
      else setSetupFieldError(input, $("#setup-folder-error"));
      renderGoogleSetup();
    });
  });
  $("#scan-storage").addEventListener("click", () => scanStorageCandidates());
  $("#cleanup-storage").addEventListener("click", cleanupStorageCandidates);
  $$(".setting-card[data-setting-id]").forEach((details) => {
    const collapsed = readLocalJson("drivedock_setting_collapsed", []);
    if (collapsed.includes(details.dataset.settingId) && details.dataset.settingId !== "version") details.open = false;
    details.addEventListener("toggle", () => {
      const current = new Set(readLocalJson("drivedock_setting_collapsed", []));
      if (details.open) current.delete(details.dataset.settingId);
      else current.add(details.dataset.settingId);
      localStorage.setItem("drivedock_setting_collapsed", JSON.stringify([...current]));
    });
  });

  $$('[data-close-modal]').forEach((button) =>
    button.addEventListener("click", () => closeModal(button.closest(".modal-backdrop"))),
  );
  $$(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeModal(backdrop);
    });
    backdrop.addEventListener("keydown", trapModalFocus);
  });
}

async function initialize() {
  applyTheme(localStorage.getItem("drivedock_theme") || "dark", false);
  const identityReady = loadGoogleIdentityServices().catch(() => null);
  const hint = autoAllowed() ? readLocalJson("drivedock_profile_hint", null) : null;
  if (hint?.name) {
    $("#account-name").textContent = hint.name;
    $("#account-status").textContent = "正在恢復登入…";
  }
  initializeEvents();
  updateOnlineStatus();
  renderAccount();
  renderFiles();
  renderPhotos();
  renderNotes();
  renderSettings();
  applyRoute();
  const updateTask = (async () => {
    await registerServiceWorker();
    const updateNotice = sessionStorage.getItem("drivedock_update_notice");
    if (updateNotice) { sessionStorage.removeItem("drivedock_update_notice"); showToast(updateNotice); }
    await checkForAppUpdate({ manual: false, autoApply: true });
  })();
  await Promise.all([loadPublicConfig(), restoreSession()]);
  initializeGoogleSignIn();
  if (state.canManage) await loadAdminSettings();
  state.booted = true;
  void identityReady.then(tryProfileLogin);
  updateOnlineStatus();
  renderFileSurface();
  applyRoute();
  const setupNotice = sessionStorage.getItem("drivedock_setup_notice") || sessionStorage.getItem("drivedock_bootstrap_notice");
  if (setupNotice) {
    sessionStorage.removeItem("drivedock_setup_notice");
    sessionStorage.removeItem("drivedock_bootstrap_notice");
    showToast(setupNotice);
  }
  await updateTask;
}

initialize().catch((error) => { console.error(error); showToast("初始化未完成，請重新整理後再試", "error"); });
