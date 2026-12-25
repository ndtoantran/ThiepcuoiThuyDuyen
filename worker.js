import { DurableObject } from "cloudflare:workers";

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
        CREATE TABLE IF NOT EXISTS invites (
          slug TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL
        );
      `);
    });
  }

  /** Tạo link mời gọn. Cùng một tên thì trả lại link cũ; khác tên mà trùng link (Toàn / Toán) thì thêm số ở cuối. */
  createInvite(name) {
    const cleanName = String(name || "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!cleanName) return { ok: false, error: "Vui lòng nhập tên khách mời." };
    const sql = this.ctx.storage.sql;
    const existing = [...sql.exec("SELECT slug FROM invites WHERE name = ?", cleanName)][0];
    if (existing) return { ok: true, name: cleanName, slug: existing.slug };

    const base = slugify(cleanName) || "khach";
    let slug = base;
    for (let n = 2; [...sql.exec("SELECT 1 AS ok FROM invites WHERE slug = ?", slug)].length; n++) slug = `${base}-${n}`;
    sql.exec("INSERT INTO invites (slug, name, created_at) VALUES (?, ?, ?)", slug, cleanName, new Date().toISOString());
    return { ok: true, name: cleanName, slug };
  }

  getInviteName(slug) {
    const row = [...this.ctx.storage.sql.exec("SELECT name FROM invites WHERE slug = ?", slug)][0];
    return row ? row.name : "";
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

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

const STORE_NAME = "thuyduyen-nhagai-2027";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return jsonResponse({ ok: true }, 204);
    }

    if (url.pathname === "/api/wishes" || url.pathname === "/api/rsvp" || url.pathname === "/api/invites") {
      if (!env.WEDDING_STORE) {
        return jsonResponse({ ok: false, error: "Storage binding chưa sẵn sàng." }, 503);
      }

      const id = env.WEDDING_STORE.idFromName(STORE_NAME);
      const stub = env.WEDDING_STORE.get(id);

      try {
        if (url.pathname === "/api/invites") {
          if (request.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
          const body = await request.json().catch(() => null);
          const result = await stub.createInvite(body?.name);
          return jsonResponse(result, result.ok ? 201 : 400);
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
