import { DurableObject } from "cloudflare:workers";

/**
 * Đăng nhập trang /admin.
 * Trình duyệt biến mật khẩu thành khóa bằng PBKDF2 (xem admin.html), máy chủ chỉ giữ SHA-256 của khóa đó,
 * nên không ở đâu lưu hay nhận mật khẩu gốc. Đổi mật khẩu: tạo lại cả PW_SALT trong admin.html và mã dưới đây.
 */
const ADMIN_KEY_HASH = "568bebc7ff1be5f9032f20ae6b73b3e8b967ab62fc78ce6699580e2d0b0d72aa";
const SESSION_MS = 24 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 5;
const MAX_ATTEMPTS_TOTAL = 100;

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (text) => toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const cleanText = (text, max) => String(text ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** "Anh Toàn và người thương" -> "anh-toan-va-nguoi-thuong" */
function slugify(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const escapeAttr = (text) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Ghi tên khách vào phần mô tả (khung xem trước trên Zalo) và thẻ guest-name để app.js hiện tên lên thiệp. */
function personalizeHtml(html, name) {
  const safe = escapeAttr(name);
  return html
    .replace(/<meta (?:name|property)="(?:description|og:description|twitter:description)"[^>]*>/g, (tag) =>
      tag.replace("Quý Khách", () => safe)
    )
    .replace("</title>", () => `</title>\n  <meta name="guest-name" content="${safe}" />`);
}

/**
 * SQLite-backed Durable Object lưu trữ trực tuyến Lời chúc (wishes) & Xác nhận tham dự (rsvps)
 * cho Thiệp Nhà Gái (Lễ Vu Quy — Ngô Thùy Duyên & Trần Đình Toàn).
 */
export class WeddingStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS wishes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS rsvps (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          status TEXT NOT NULL,
          guests INTEGER NOT NULL DEFAULT 1,
          side TEXT NOT NULL DEFAULT '',
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash TEXT PRIMARY KEY,
          expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS admin_attempts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ip TEXT NOT NULL,
          at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS invites (
          slug TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS guests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          zone TEXT NOT NULL DEFAULT '',
          slug TEXT NOT NULL DEFAULT '',
          sent INTEGER NOT NULL DEFAULT 0,
          note TEXT NOT NULL DEFAULT '',
          origin TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS guest_links (
          slug TEXT PRIMARY KEY,
          guest_id INTEGER NOT NULL
        );
      `);
    });
  }

  /** Trả về { ok, token } khi đúng mật khẩu; ghi nhận lượt thử trước khi so khớp để không lách được giới hạn. */
  async login(key, ip) {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    sql.exec("DELETE FROM admin_attempts WHERE at < ?", now - ATTEMPT_WINDOW_MS);
    sql.exec("DELETE FROM admin_sessions WHERE expires_at < ?", now);
    const total = [...sql.exec("SELECT COUNT(*) AS n FROM admin_attempts")][0].n;
    const mine = [...sql.exec("SELECT COUNT(*) AS n FROM admin_attempts WHERE ip = ?", ip)][0].n;
    if (mine >= MAX_ATTEMPTS_PER_IP || total >= MAX_ATTEMPTS_TOTAL) return { ok: false, locked: true };
    sql.exec("INSERT INTO admin_attempts (ip, at) VALUES (?, ?)", ip, now);

    if (!safeEqual(await sha256(key), ADMIN_KEY_HASH)) return { ok: false };

    const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await sha256(token);
    sql.exec("INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)", tokenHash, now + SESSION_MS);
    sql.exec("DELETE FROM admin_attempts WHERE ip = ?", ip);
    return { ok: true, token };
  }

  async checkSession(token) {
    if (!token) return false;
    const rows = [...this.ctx.storage.sql.exec(
      "SELECT 1 AS ok FROM admin_sessions WHERE token_hash = ? AND expires_at > ?",
      await sha256(token),
      Date.now()
    )];
    return rows.length > 0;
  }

  async logout(token) {
    if (token) this.ctx.storage.sql.exec("DELETE FROM admin_sessions WHERE token_hash = ?", await sha256(token));
  }

  /*
   * Danh sách khách mời ở trang /admin.
   * guest_links giữ mọi link từng tạo cho một khách, nên đổi tên rồi tạo link mới thì link cũ vẫn mở đúng tên hiện tại.
   * Bảng invites chứa link tạo từ bản trước khi có danh sách, chỉ còn để đọc.
   */
  listGuests() {
    return [...this.ctx.storage.sql.exec("SELECT id, name, zone, slug, sent, note FROM guests ORDER BY id")];
  }

  getGuest(id) {
    return [...this.ctx.storage.sql.exec("SELECT id, name, zone, slug, sent, note FROM guests WHERE id = ?", Number(id) || 0)][0];
  }

  addGuest(name, zone, note = "", origin = "") {
    const cleanName = cleanText(name, 80);
    if (!cleanName) return { ok: false, error: "Vui lòng nhập tên khách mời." };
    const row = [...this.ctx.storage.sql.exec(
      "INSERT INTO guests (name, zone, note, origin) VALUES (?, ?, ?, ?) RETURNING id",
      cleanName,
      cleanText(zone, 40),
      cleanText(note, 200),
      origin
    )][0];
    return { ok: true, guest: this.getGuest(row.id) };
  }

  /** Nhập từ Excel. origin ghi lại dòng gốc trong file, nên nhập lại cùng file không thêm trùng dù tên đã được sửa. */
  importGuests(list) {
    const known = new Set([...this.ctx.storage.sql.exec("SELECT origin FROM guests")].map((r) => r.origin));
    const seen = {};
    let added = 0;
    for (const item of list.slice(0, 2000)) {
      const key = `${cleanText(item?.name, 80)}|${cleanText(item?.zone, 40)}`;
      seen[key] = (seen[key] || 0) + 1;
      const origin = `${key}|${seen[key]}`;
      if (!known.has(origin) && this.addGuest(item?.name, item?.zone, "", origin).ok) added++;
    }
    return { ok: true, added, guests: this.listGuests() };
  }

  updateGuest(id, changes) {
    const guest = this.getGuest(id);
    if (!guest) return { ok: false, error: "Khách này không còn trong danh sách." };
    const sql = this.ctx.storage.sql;
    if (changes.name !== undefined) {
      const name = cleanText(changes.name, 80);
      if (!name) return { ok: false, error: "Tên khách không được để trống." };
      // Chưa gửi thiệp mà đổi tên thì tạo lại link cho khớp tên; đã gửi rồi thì giữ nguyên link
      const slug = name !== guest.name && !guest.sent ? "" : guest.slug;
      sql.exec("UPDATE guests SET name = ?, slug = ? WHERE id = ?", name, slug, guest.id);
    }
    if (changes.zone !== undefined) sql.exec("UPDATE guests SET zone = ? WHERE id = ?", cleanText(changes.zone, 40), guest.id);
    if (changes.note !== undefined) sql.exec("UPDATE guests SET note = ? WHERE id = ?", cleanText(changes.note, 200), guest.id);
    if (changes.sent !== undefined) sql.exec("UPDATE guests SET sent = ? WHERE id = ?", changes.sent ? 1 : 0, guest.id);
    if (changes.createLink) this.createGuestLink(guest.id);
    return { ok: true, guest: this.getGuest(guest.id) };
  }

  /** Hai khách trùng link (Trang / Trang, Toàn / Toán) thì khách sau có thêm số ở cuối. */
  createGuestLink(id) {
    const guest = this.getGuest(id);
    if (guest.slug) return;
    const sql = this.ctx.storage.sql;
    const base = slugify(guest.name) || "khach";
    for (let n = 1; ; n++) {
      const slug = n === 1 ? base : `${base}-${n}`;
      const owner = [...sql.exec("SELECT guest_id FROM guest_links WHERE slug = ?", slug)][0];
      if (owner ? owner.guest_id !== guest.id : this.getOldInviteName(slug)) continue;
      if (!owner) sql.exec("INSERT INTO guest_links (slug, guest_id) VALUES (?, ?)", slug, guest.id);
      sql.exec("UPDATE guests SET slug = ? WHERE id = ?", slug, guest.id);
      return;
    }
  }

  deleteGuest(id) {
    const numId = Number(id) || 0;
    this.ctx.storage.sql.exec("DELETE FROM guest_links WHERE guest_id = ?", numId);
    this.ctx.storage.sql.exec("DELETE FROM guests WHERE id = ?", numId);
    return { ok: true };
  }

  getOldInviteName(slug) {
    const row = [...this.ctx.storage.sql.exec("SELECT name FROM invites WHERE slug = ?", slug)][0];
    return row ? row.name : "";
  }

  getInviteName(slug) {
    const row = [...this.ctx.storage.sql.exec(
      "SELECT g.name FROM guest_links l JOIN guests g ON g.id = l.guest_id WHERE l.slug = ?",
      slug
    )][0];
    return row ? row.name : this.getOldInviteName(slug);
  }

  listWishes() {
    const cursor = this.ctx.storage.sql.exec(
      "SELECT id, name, message, created_at FROM wishes ORDER BY id DESC LIMIT 300"
    );
    return [...cursor];
  }

  addWish(name, message) {
    const cleanName = String(name || "").trim().slice(0, 80);
    const cleanMsg = String(message || "").trim().slice(0, 500);
    if (!cleanName || !cleanMsg) {
      return { ok: false, error: "Vui lòng nhập đầy đủ tên và lời chúc." };
    }
    const createdAt = new Date().toISOString();
    this.ctx.storage.sql.exec(
      "INSERT INTO wishes (name, message, created_at) VALUES (?, ?, ?)",
      cleanName,
      cleanMsg,
      createdAt
    );
    return {
      ok: true,
      wish: { name: cleanName, message: cleanMsg, created_at: createdAt },
      wishes: this.listWishes()
    };
  }

  deleteWish(id) {
    const numId = parseInt(id, 10);
    if (!Number.isFinite(numId)) return { ok: false, error: "ID không hợp lệ." };
    this.ctx.storage.sql.exec("DELETE FROM wishes WHERE id = ?", numId);
    return { ok: true };
  }

  listRsvps() {
    const cursor = this.ctx.storage.sql.exec(
      "SELECT id, name, status, guests, side, note, created_at FROM rsvps ORDER BY id DESC LIMIT 500"
    );
    return [...cursor];
  }

  addRsvp(payload) {
    const cleanName = String(payload?.name || "").trim().slice(0, 80);
    const status = payload?.status === "declined" ? "declined" : "attending";
    const guests = status === "attending" ? Math.min(20, Math.max(1, parseInt(payload?.guests, 10) || 1)) : 0;
    const side = String(payload?.side || "").trim().slice(0, 60);
    const note = String(payload?.note || "").trim().slice(0, 200);
    if (!cleanName) {
      return { ok: false, error: "Vui lòng nhập họ và tên." };
    }
    const createdAt = new Date().toISOString();
    this.ctx.storage.sql.exec(
      "INSERT INTO rsvps (name, status, guests, side, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      cleanName,
      status,
      guests,
      side,
      note,
      createdAt
    );
    return {
      ok: true,
      rsvp: { name: cleanName, status, guests, side, note, created_at: createdAt }
    };
  }

  deleteRsvp(id) {
    const numId = parseInt(id, 10);
    if (!Number.isFinite(numId)) return { ok: false, error: "ID không hợp lệ." };
    this.ctx.storage.sql.exec("DELETE FROM rsvps WHERE id = ?", numId);
    return { ok: true };
  }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      ...extraHeaders
    }
  });
}

const STORE_NAME = "thuyduyen-nhagai-2027";
const COOKIE = "admin_session";

function sessionCookie(token, maxAgeSeconds) {
  return { "Set-Cookie": `${COOKIE}=${token}; Path=/api; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Strict` };
}

function readSessionToken(request) {
  const match = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)admin_session=([0-9a-f]{64})(?:;|$)/);
  return match ? match[1] : "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return jsonResponse({ ok: true }, 204);
    }

    if (url.pathname === "/api/wishes" || url.pathname === "/api/rsvp" || url.pathname === "/api/guests" || url.pathname === "/api/admin/session") {
      if (!env.WEDDING_STORE) {
        return jsonResponse({ ok: false, error: "Storage binding chưa sẵn sàng." }, 503);
      }

      const id = env.WEDDING_STORE.idFromName(STORE_NAME);
      const stub = env.WEDDING_STORE.get(id);

      try {
        const token = readSessionToken(request);

        if (url.pathname === "/api/admin/session") {
          if (request.method === "GET") {
            return jsonResponse({ ok: true, loggedIn: await stub.checkSession(token) });
          }
          if (request.method === "POST") {
            const body = await request.json().catch(() => null);
            const key = String(body?.key || "");
            if (!/^[0-9a-f]{64}$/.test(key)) return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400);
            const result = await stub.login(key, request.headers.get("CF-Connecting-IP") || "unknown");
            if (result.ok) return jsonResponse({ ok: true }, 200, sessionCookie(result.token, SESSION_MS / 1000));
            if (result.locked) {
              return jsonResponse({ ok: false, error: "Nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút." }, 429);
            }
            return jsonResponse({ ok: false, error: "Mật khẩu không đúng." }, 401);
          }
          if (request.method === "DELETE") {
            await stub.logout(token);
            return jsonResponse({ ok: true }, 200, sessionCookie("", 0));
          }
          return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
        }

        // Khách chỉ được gửi xác nhận / lời chúc và xem lời chúc; mọi thao tác còn lại phải đăng nhập
        const isPublic =
          url.pathname !== "/api/guests" &&
          (request.method === "POST" || (request.method === "GET" && url.pathname === "/api/wishes"));
        if (!isPublic && !(await stub.checkSession(token))) {
          return jsonResponse({ ok: false, error: "Vui lòng đăng nhập." }, 401);
        }

        if (url.pathname === "/api/guests") {
          if (request.method === "GET") return jsonResponse({ ok: true, guests: await stub.listGuests() });
          if (request.method === "DELETE") return jsonResponse(await stub.deleteGuest(url.searchParams.get("id")));
          if (request.method !== "POST" && request.method !== "PATCH") {
            return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
          }
          const body = await request.json().catch(() => null);
          if (!body) return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400);
          const result =
            request.method === "PATCH"
              ? await stub.updateGuest(body.id, body)
              : Array.isArray(body.guests)
                ? await stub.importGuests(body.guests)
                : await stub.addGuest(body.name, body.zone, body.note);
          return jsonResponse(result, result.ok ? 200 : 400);
        }

        if (url.pathname === "/api/wishes") {
          if (request.method === "GET") {
            const wishes = await stub.listWishes();
            return jsonResponse({ ok: true, wishes });
          }
          if (request.method === "POST") {
            const body = await request.json().catch(() => null);
            if (!body) return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400);
            const result = await stub.addWish(body.name, body.message);
            return jsonResponse(result, result.ok ? 201 : 400);
          }
          if (request.method === "DELETE") {
            const idParam = url.searchParams.get("id");
            const result = await stub.deleteWish(idParam);
            return jsonResponse(result, result.ok ? 200 : 400);
          }
          return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
        }

        if (url.pathname === "/api/rsvp") {
          if (request.method === "GET") {
            const rsvps = await stub.listRsvps();
            const attending = rsvps.filter((r) => r.status === "attending");
            const totalGuests = attending.reduce((sum, r) => sum + (Number(r.guests) || 0), 0);
            return jsonResponse({
              ok: true,
              totalResponses: rsvps.length,
              attendingResponses: attending.length,
              totalGuests,
              rsvps
            });
          }
          if (request.method === "POST") {
            const body = await request.json().catch(() => null);
            if (!body) return jsonResponse({ ok: false, error: "Dữ liệu không hợp lệ." }, 400);
            const result = await stub.addRsvp(body);
            return jsonResponse(result, result.ok ? 201 : 400);
          }
          if (request.method === "DELETE") {
            const idParam = url.searchParams.get("id");
            const result = await stub.deleteRsvp(idParam);
            return jsonResponse(result, result.ok ? 200 : 400);
          }
          return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
        }
      } catch (err) {
        return jsonResponse({ ok: false, error: "Lỗi máy chủ lưu trữ." }, 500);
      }
    }

    // Link mời riêng từng khách: /moi-anh-toan-va-nguoi-thuong
    const invite = url.pathname.match(/^\/moi-([a-z0-9-]+?)\/?$/i);
    if (invite && (request.method === "GET" || request.method === "HEAD")) {
      if (url.pathname.endsWith("/")) return Response.redirect(url.origin + url.pathname.slice(0, -1), 302);
      let name = "";
      try {
        name = await env.WEDDING_STORE.get(env.WEDDING_STORE.idFromName(STORE_NAME)).getInviteName(invite[1].toLowerCase());
      } catch (_) {
        // Không đọc được tên thì vẫn mở thiệp bình thường
      }
      const page = await env.ASSETS.fetch(new Request(new URL("/", url)));
      const html = await page.text();
      return new Response(name ? personalizeHtml(html, name) : html, {
        status: page.status,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" }
      });
    }

    if (
      url.pathname === "/thuy-duyen-dinh-toan" ||
      url.pathname === "/thuy-duyen-dinh-toan/" ||
      url.pathname === "/le-vu-quy" ||
      url.pathname === "/le-vu-quy/"
    ) {
      return env.ASSETS.fetch(new Request(new URL("/", url), request));
    }

    return env.ASSETS.fetch(request);
  }
};
