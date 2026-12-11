const ALLOWED = {
  facebook: new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"]),
  tiktok: new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com"])
};

const corsHeaders = origin => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
});
function reply(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...corsHeaders(origin)}
  });
}
function validOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (allowed.includes("*")) return origin;
  return allowed.includes(origin) ? origin : false;
}
function decode(s) {
  return s.replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
    .replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
    .replace(/&#([0-9]+);/g,(_,n)=>String.fromCodePoint(Number(n)));
}
function unescapeJson(s) {
  return decode(s).replace(/\\u002F/gi,"/").replace(/\\u003A/gi,":")
    .replace(/\\\//g,"/").replace(/&amp;/gi,"&");
}

// Parse meta tags without depending on whether property/name or content comes first.
function getMeta(html, key) {
  const wanted = key.toLowerCase();
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const attrs = {};
    const re = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    let m;
    while ((m = re.exec(tag))) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
    if ((attrs.property || "").toLowerCase() === wanted ||
        (attrs.name || "").toLowerCase() === wanted) {
      if (attrs.content) return unescapeJson(attrs.content);
    }
  }
  return null;
}
function findJsonAvatar(html) {
  const patterns = [
    /"avatarLarger"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
    /"avatarMedium"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
    /"avatarThumb"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/i,
    /"(?:avatarLarger|avatarMedium|avatarThumb|avatar_large|avatar_medium|avatar_thumb|profile_pic_url|profilePicUrl|profilePic)"\s*:\s*"([^"]+)"/i,
    /"image"\s*:\s*\{\s*"url"\s*:\s*"([^"]+)"/i
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return unescapeJson(m[1]);
  }
  return null;
}
function validateProfile(raw, platform) {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !ALLOWED[platform]?.has(u.hostname.toLowerCase()) || u.username || u.password) return null;
    return u;
  } catch { return null; }
}
async function safeFetch(url, options = {}) {
  return fetch(url, {signal: AbortSignal.timeout(12000), ...options});
}
async function getHtml(url, platform) {
  let current = url;
  for (let i = 0; i < 4; i++) {
    const response = await safeFetch(current, {
      redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml"
      }
    });
    if ([301,302,303,307,308].includes(response.status)) {
      const loc = response.headers.get("Location");
      if (!loc) throw new Error("Profile chuyển hướng không hợp lệ.");
      const next = new URL(loc, current);
      if (next.protocol !== "https:" || !ALLOWED[platform].has(next.hostname.toLowerCase()))
        throw new Error("Profile chuyển hướng sang domain không được hỗ trợ.");
      current = next.href;
      continue;
    }
    if (!response.ok) throw new Error(`Không tải được profile (HTTP ${response.status}).`);
    if (!(response.headers.get("content-type") || "").toLowerCase().includes("text/html"))
      throw new Error("Nền tảng không trả về trang HTML công khai.");
    const html = await response.text();
    if (html.length > 4_000_000) throw new Error("HTML profile vượt giới hạn xử lý.");
    return html;
  }
  throw new Error("Profile chuyển hướng quá nhiều lần.");
}

function sized(url, size) {
  try {
    const u = new URL(url);
    if (u.hostname === "cdn.discordapp.com") u.searchParams.set("size", String(size));
    return u.href;
  } catch { return url; }
}
async function profileLookup(body) {
  const platform = body.platform;
  if (!["facebook","tiktok"].includes(platform)) throw new Error("Nền tảng không hợp lệ.");
  const url = validateProfile(body.url, platform);
  if (!url) throw new Error(`Hãy nhập link HTTPS hợp lệ từ ${platform}.`);

  const html = await getHtml(url.href, platform);
  const avatar = getMeta(html,"og:image:secure_url") ||
    getMeta(html,"og:image") ||
    getMeta(html,"twitter:image") ||
    getMeta(html,"twitter:image:src") ||
    findJsonAvatar(html);

  if (!avatar) {
    const loginWall = /login|log in|đăng nhập|checkpoint|captcha/i.test(html.slice(0, 250000));
    if (platform === "facebook" && loginWall)
      throw new Error("Facebook đang trả về trang đăng nhập/xác minh thay vì profile công khai. Worker không thể đọc avatar từ trang này; hãy thử link profile công khai khác.");
    throw new Error("Không tìm thấy ảnh đại diện trong dữ liệu công khai. Profile có thể riêng tư, yêu cầu đăng nhập hoặc nền tảng đã thay đổi cách hiển thị dữ liệu.");
  }
  let image;
  try { image = new URL(avatar); } catch { throw new Error("URL avatar trong profile không hợp lệ."); }
  if (!["https:","http:"].includes(image.protocol)) throw new Error("Giao thức ảnh không hợp lệ.");
  const title = getMeta(html,"og:title") || getMeta(html,"twitter:title") || "Không đọc được tên tài khoản";
  return {
    platform,
    username: title,
    handle: "",
    avatar: image.href,
    source: "Public HTML metadata / profile JSON"
  };
}
export default {
  async fetch(request, env) {
    const origin = validOrigin(request, env);
    if (origin === false) return reply({ok:false,error:"Origin không được phép."},403,null);
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET")
      return reply({ok:true,service:"Avatar Finder API",version:"2.1.0"},200,origin);
    if (request.method !== "POST" || url.pathname !== "/api/lookup/profile")
      return reply({ok:false,error:"API endpoint không tồn tại."},404,origin);
    try {
      const body = await request.json();
      const size = [256,512,1024].includes(Number(body.size)) ? Number(body.size) : 1024;
      const result = await profileLookup(body);
      result.avatar = sized(result.avatar,size);
      return reply({ok:true,result},200,origin);
    } catch (err) {
      return reply({ok:false,error:err.name === "TimeoutError" ? "Request timeout. Hãy thử lại." : (err.message || "Lookup failed.")},422,origin);
    }
  }
};
