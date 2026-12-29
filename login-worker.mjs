// Cloudflare Worker. Configure secrets in the Worker, never in the website.
const DRIVE = "https://www.googleapis.com/auth/drive";
const TTL = 30 * 86400000;
const encode = s => new TextEncoder().encode(s);
const random = () => crypto.randomUUID().replaceAll("-","") + crypto.randomUUID().replaceAll("-","");
const reply = (payload, status = 200) => Response.json(payload,{status,headers:{"Cache-Control":"no-store"}});
const fail = (status=401) => reply({error:status === 401 ? "請重新授權" : "登入服務暫時無法使用"},status);

async function oauth(env,params) {
  const body = new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,...params});
  const response = await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",body,redirect:"manual",signal:AbortSignal.timeout(7000)
  });
  if (response.status >= 300 && response.status < 400) throw new Error("Unexpected redirect");
  const data = await response.json();
  if (!response.ok || !data.access_token || !(data.expires_in > 15)) {
    if (data.error === "invalid_grant") return null;
    throw new Error("OAuth unavailable");
  }
  if (data.scope && !data.scope.split(" ").includes(DRIVE)) return null;
  return data;
}
async function profileOf(token) {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo",{
    headers:{Authorization:"Bearer " + token.access_token},redirect:"manual",signal:AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error("Unable to verify account");
  const profile = await response.json();
  if (!profile.sub) throw new Error("Missing profile");
  return profile;
}
const clientToken = (token,sub) => ({access_token:token.access_token,expires_in:token.expires_in,sub});
async function verifier(jwk) {
  if (jwk?.kty !== "EC" || jwk.crv !== "P-256" || jwk.d) throw new Error("Invalid device key");
  return crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
}
export class LoginSession {
  constructor(ctx,env) { this.ctx = ctx; this.env = env; this.store = ctx.storage; }
  async alarm() {
    const record = await this.store.get("record");
    if (!record || record.until <= Date.now()) await this.store.deleteAll();
    else await this.store.setAlarm(record.until);
  }
  async fetch(request) {
    const input = await request.json();
    const path = new URL(request.url).pathname;
    if (path === "/create") {
      const until = Date.now() + TTL;
      await this.store.setAlarm(until);
      await this.store.put("record",{...input,until,seen:[]});
      return reply({ok:true});
    }
    const record = await this.store.get("record");
    if (!record || record.until <= Date.now() || record.clientId !== this.env.GOOGLE_CLIENT_ID ||
        record.origin !== this.env.APP_ORIGIN || record.handle !== input.handle) return fail();
    if (!Number.isSafeInteger(input.time) || Math.abs(Date.now()-input.time)>120000 ||
        !/^[a-f0-9-]{36}$/.test(input.nonce)) return fail(400);
    const proof = Uint8Array.from(atob(input.signature),c=>c.charCodeAt(0));
    const bytes = encode([new URL(request.url).origin,path.slice(1),input.handle,input.time,input.nonce].join("\n"));
    if (!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},await verifier(record.publicKey),proof,bytes)) return fail();
    const allowed = await this.store.transaction(async tx=>{
      const latest = await tx.get("record");
      if (!latest || latest.seen.some(x=>x.nonce===input.nonce)) return false;
      if (path === "/logout") { await tx.delete("record"); return true; }
      const seen = latest.seen.filter(x=>x.time>=Date.now()-120000);
      if (seen.length >= 60) return false;
      seen.push({time:input.time,nonce:input.nonce});
      await tx.put("record",{...latest,seen});
      return true;
    });
    if (!allowed) return fail(429);
    if (path === "/logout") return reply({ok:true});
    const token = await oauth(this.env,{refresh_token:record.refresh,grant_type:"refresh_token"});
    if (!token) { await this.store.deleteAll(); return fail(); }
    const latest = await this.store.get("record");
    if (!latest || latest.until <= Date.now()) return fail();
    if (token.refresh_token) await this.store.put("record",{...latest,refresh:token.refresh_token});
    return reply(clientToken(token,record.sub));
  }
}

async function serve(request,env) {
  const url = new URL(request.url);
  if (!["/session","/logout","/exchange"].includes(url.pathname)) return fail(404);
  if (request.method==="OPTIONS") return new Response(null,{status:204});
  if (request.method !== "POST" || request.headers.get("X-DriveDock")!=="1" ||
      request.headers.get("Content-Type")?.split(";")[0]!=="application/json") return fail(403);
  if (!env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CLIENT_ID || !env.SESSIONS) return fail(503);
  const body = await request.text();
  if (body.length>8192) return fail(413);
  const data = JSON.parse(body);
  const instance = handle=>env.SESSIONS.get(env.SESSIONS.idFromName(handle));
  if (url.pathname === "/exchange") {
    if (!data.code || data.clientId !== env.GOOGLE_CLIENT_ID) return reply({error:"請使用與登入服務相同的 Web Client ID"},400);
    await verifier(data.publicKey);
    const token = await oauth(env,{code:data.code,redirect_uri:env.APP_ORIGIN,grant_type:"authorization_code"});
    if (!token) return fail();
    const profile = await profileOf(token);
    const out = {...clientToken(token,profile.sub),profile};
    if (!token.refresh_token) return reply(out);
    const handle = random();
    const init = await instance(handle).fetch(url.origin+"/create",{method:"POST",body:JSON.stringify({
      handle, origin:env.APP_ORIGIN, clientId:data.clientId, sub:profile.sub,
      publicKey:data.publicKey, refresh:token.refresh_token
    })});
    if (!init.ok) return fail(503);
    return reply({...out,handle});
  }
  if (!/^[a-f0-9]{64}$/.test(data.handle)) return fail();
  return instance(data.handle).fetch(url.href,{method:"POST",body});
}

export default {
  async fetch(request,env) {
    if (!env.APP_ORIGIN?.startsWith("https://") || request.headers.get("Origin") !== env.APP_ORIGIN) return fail(403);
    let response;
    try { response = await serve(request,env); } catch { response = fail(503); }
    const headers = new Headers(response.headers);
    headers.set("Access-Control-Allow-Origin",env.APP_ORIGIN);
    headers.set("Access-Control-Allow-Methods","POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers","Content-Type, X-DriveDock");
    headers.set("Cache-Control","no-store");
    headers.set("Vary","Origin");
    return new Response(response.body,{status:response.status,headers});
  }
};
