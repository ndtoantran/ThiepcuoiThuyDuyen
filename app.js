/**
 * THIỆP CƯỚI NHÀ GÁI (LỄ VU QUY) — KAT WEDDING EDITORIAL
 * Cô dâu: Ngô Thùy Duyên & Chú rể: Trần Đình Toàn — 21.02.2027
 */

(function () {
  "use strict";

  const cfg = window.WEDDING_CONFIG;
  if (!cfg) return;

  const STORAGE_KEYS = {
    WISHES: "thiep_thuyduyen_nhagai_wishes_v1",
    RSVP: "thiep_thuyduyen_nhagai_rsvp_v1"
  };

  const canUseApi = window.location.protocol === "http:" || window.location.protocol === "https:";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, "0");
  }

  function formatWishTime(isoOrLabel) {
    if (!isoOrLabel) return "";
    if (!/^\d{4}-\d{2}-\d{2}T/.test(isoOrLabel)) return isoOrLabel;
    const d = new Date(isoOrLabel);
    if (Number.isNaN(d.getTime())) return "";
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())} · ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  /* ==================== 1. HYDRATE CONTENT ==================== */
  function hydrateInvitation() {
    const first = cfg.brideFirst ? cfg.bride : cfg.groom;
    const second = cfg.brideFirst ? cfg.groom : cfg.bride;

    $$('[data-person="first-short"]').forEach((el) => (el.textContent = first.shortName));
    $$('[data-person="second-short"]').forEach((el) => (el.textContent = second.shortName));
    $$('[data-person="first-full"]').forEach((el) => (el.textContent = first.fullName));
    $$('[data-person="second-full"]').forEach((el) => (el.textContent = second.fullName));

    const fullDate = `${pad2(cfg.reception.day)}.${pad2(cfg.reception.month)}.${cfg.reception.year}`;
    $("#save-date-full").textContent = fullDate;
    $("#ceremony-date-big").textContent = fullDate;
    $("#reception-date-big").textContent = cfg.reception.banquetDateText || fullDate;

    const params = new URLSearchParams(window.location.search);
    const urlGuest = (params.get("guest") || params.get("khach") || params.get("to") || "").trim();
    const guestName = urlGuest || cfg.envelope.defaultGuestName;
    $("#envelope-guest-name").textContent = guestName;
    $("#main-guest-name").textContent = guestName;
    if (urlGuest) {
      const nameField = $("#guest-name-field");
      if (nameField) nameField.value = urlGuest;
    }

    // Hai họ: Nhà Gái trước, Nhà Trai sau
    const familyOrder = cfg.brideFirst
      ? [
          { role: "NHÀ GÁI", data: cfg.bride },
          { role: "NHÀ TRAI", data: cfg.groom }
        ]
      : [
          { role: "NHÀ TRAI", data: cfg.groom },
          { role: "NHÀ GÁI", data: cfg.bride }
        ];

    $("#families-grid").innerHTML = familyOrder
      .map(
        ({ role, data }) => `
        <div class="family-col">
          <p class="family-role">${escapeHtml(role)}</p>
          <p class="family-parent-name">Ông ${escapeHtml(data.father)}</p>
          <p class="family-parent-name">Bà ${escapeHtml(data.mother)}</p>
          <p class="family-address">${escapeHtml(data.address)}</p>
        </div>`
      )
      .join("");

    // Lễ Vu Quy & Bữa Cơm Thân Mật
    $("#ceremony-time-line").textContent = `Được tổ chức vào lúc ${cfg.ceremony.time} - ${cfg.ceremony.weekday}`;
    $("#ceremony-lunar").textContent = `(${cfg.ceremony.lunarText})`;
    $("#ceremony-place-title").textContent = cfg.ceremony.placeTitle;
    $("#ceremony-place-addr").textContent = cfg.ceremony.placeAddress;
    $("#ceremony-map-link").href = cfg.ceremony.mapUrl;

    $("#reception-time-line").textContent = `Được tổ chức vào lúc ${cfg.reception.banquetTime} - ${cfg.reception.banquetWeekday}`;
    $("#reception-lunar").textContent = `(${cfg.reception.banquetLunarText})`;
    $("#venue-name").textContent = cfg.reception.venueName;
    $("#venue-address").textContent = cfg.reception.venueAddress;
    $("#directions-link").href = cfg.reception.googleMapsUrl;

    renderMiniCalendar(cfg.reception.year, cfg.reception.month, cfg.reception.day, cfg.reception.banquetDay);
  }

  /* ==================== 2. MINI CALENDAR ==================== */
  function renderMiniCalendar(year, month, weddingDay, banquetDay) {
    const container = $("#mini-calendar");
    const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    const firstDayJs = new Date(year, month - 1, 1).getDay();
    const startOffset = (firstDayJs + 6) % 7;
    const totalDays = new Date(year, month, 0).getDate();

    let daysHtml = "";
    for (let i = 0; i < startOffset; i++) daysHtml += `<span class="cal-day"></span>`;
    for (let d = 1; d <= totalDays; d++) {
      const cls = d === weddingDay ? " is-wedding-day" : d === banquetDay ? " is-banquet-day" : "";
      daysHtml += `<span class="cal-day${cls}">${d}</span>`;
    }

    container.innerHTML = `
      <div class="cal-header">THÁNG ${pad2(month)} / ${year}</div>
      <div class="cal-weekdays">${weekdays.map((w) => `<span class="cal-weekday">${w}</span>`).join("")}</div>
      <div class="cal-days">${daysHtml}</div>
    `;
  }

  /* ==================== 3. COUNTDOWN ==================== */
  function initCountdown() {
    const target = new Date(cfg.reception.isoDate).getTime();
    const elD = $("#cd-days"), elH = $("#cd-hours"), elM = $("#cd-mins"), elS = $("#cd-secs");
    function tick() {
      const diff = target - Date.now();
      if (diff <= 0) { elD.textContent = elH.textContent = elM.textContent = elS.textContent = "00"; return; }
      elD.textContent = pad2(Math.floor(diff / 86400000));
      elH.textContent = pad2(Math.floor((diff % 86400000) / 3600000));
      elM.textContent = pad2(Math.floor((diff % 3600000) / 60000));
      elS.textContent = pad2(Math.floor((diff % 60000) / 1000));
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ==================== 4. ADD TO CALENDAR (.ICS) ==================== */
  function initAddToCalendar() {
    $("#add-calendar-btn").addEventListener("click", () => {
      const start = new Date(cfg.reception.isoDate);
      const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
      const fmt = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
      const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//ThiepCuoi//LeVuQuyThuyDuyen//VI",
        "BEGIN:VEVENT",
        `DTSTART:${fmt(start)}`,
        `DTEND:${fmt(end)}`,
        `SUMMARY:Lễ Vu Quy ${cfg.bride.fullName} & ${cfg.groom.fullName}`,
        `LOCATION:${cfg.ceremony.placeTitle}, ${cfg.ceremony.placeAddress}`,
        `DESCRIPTION:Trân trọng kính mời quý khách đến chung vui Lễ Vu Quy của ${cfg.bride.fullName} & ${cfg.groom.fullName}.`,
        "END:VEVENT",
        "END:VCALENDAR"
      ].join("\r\n");

      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Le-Vu-Quy-Thuy-Duyen-Dinh-Toan.ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Đã tải tệp lịch nhắc Lễ Vu Quy (.ics)");
    });
  }

  /* ==================== 5. SHARED LIGHTBOX ==================== */
  let activeLightboxList = [];
  let lightboxIdx = 0;

  function openSharedLightbox(list, idx) {
    if (!list || !list.length) return;
    activeLightboxList = list;
    lightboxIdx = ((idx % list.length) + list.length) % list.length;
    renderSharedLightbox();
    $("#lightbox").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function renderSharedLightbox() {
    const item = activeLightboxList[lightboxIdx];
    if (!item) return;
    $("#lightbox-img").src = item.src;
    $("#lightbox-caption").textContent = item.caption || `${lightboxIdx + 1} / ${activeLightboxList.length}`;
  }

  function closeSharedLightbox() {
    $("#lightbox").hidden = true;
    document.body.style.overflow = "";
  }

  function initLightboxControls() {
    const lb = $("#lightbox");
    $("#lightbox-close").addEventListener("click", closeSharedLightbox);
    $("#lightbox-prev").addEventListener("click", () => {
      if (!activeLightboxList.length) return;
      lightboxIdx = (lightboxIdx - 1 + activeLightboxList.length) % activeLightboxList.length;
      renderSharedLightbox();
    });
    $("#lightbox-next").addEventListener("click", () => {
      if (!activeLightboxList.length) return;
      lightboxIdx = (lightboxIdx + 1) % activeLightboxList.length;
      renderSharedLightbox();
    });
    lb.addEventListener("click", (e) => { if (e.target === lb) closeSharedLightbox(); });
    document.addEventListener("keydown", (e) => {
      if (lb.hidden || !activeLightboxList.length) return;
      if (e.key === "Escape") closeSharedLightbox();
      if (e.key === "ArrowLeft") { lightboxIdx = (lightboxIdx - 1 + activeLightboxList.length) % activeLightboxList.length; renderSharedLightbox(); }
      if (e.key === "ArrowRight") { lightboxIdx = (lightboxIdx + 1) % activeLightboxList.length; renderSharedLightbox(); }
    });
  }

  /* ==================== 5A. CÂU CHUYỆN TÌNH YÊU ==================== */
  function initLoveStory() {
    const chapters = cfg.loveStory || [];
    const wrap = $("#love-timeline");
    const toggleBtn = $("#story-toggle-btn");
    if (!wrap || !chapters.length) return;

    const flatStoryPhotos = [];
    const chapterStartIdx = [];
    chapters.forEach((ch) => {
      chapterStartIdx.push(flatStoryPhotos.length);
      (ch.photos || []).forEach((p) => flatStoryPhotos.push(p));
    });

    const INITIAL_CHAPTERS = 3;
    let expanded = false;

    function render() {
      const visible = expanded ? chapters : chapters.slice(0, INITIAL_CHAPTERS);
      wrap.innerHTML = visible
        .map((ch, cIdx) => {
          const photos = ch.photos || [];
          const baseIdx = chapterStartIdx[cIdx];
          const photosHtml = photos
            .map((p, pIdx) => {
              const isWide = Boolean(p.landscape) || photos.length === 1;
              return `
                <button type="button" class="story-photo-btn${isWide ? " is-wide" : ""}" data-story-photo="${baseIdx + pIdx}" aria-label="${escapeHtml(p.caption || ch.title)}">
                  <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.caption || ch.title)}" loading="lazy" />
                </button>`;
            })
            .join("");

          return `
            <article class="story-chapter">
              <span class="story-chapter-dot" aria-hidden="true">♥</span>
              <span class="story-chapter-tag">${escapeHtml(ch.chapter)}</span>
              <h3 class="story-chapter-title">${escapeHtml(ch.title)}</h3>
              <p class="story-chapter-desc">${escapeHtml(ch.desc)}</p>
              <div class="story-photos-grid">${photosHtml}</div>
            </article>`;
        })
        .join("");

      if (chapters.length > INITIAL_CHAPTERS) {
        toggleBtn.hidden = false;
        toggleBtn.textContent = expanded
          ? "Thu gọn câu chuyện tình yêu"
          : `Xem tiếp câu chuyện tình yêu (+${chapters.length - INITIAL_CHAPTERS} chương)`;
      } else {
        toggleBtn.hidden = true;
      }

      $$("[data-story-photo]", wrap).forEach((btn) => {
        btn.addEventListener("click", () => openSharedLightbox(flatStoryPhotos, Number(btn.dataset.storyPhoto) || 0));
      });
    }

    toggleBtn.addEventListener("click", () => { expanded = !expanded; render(); });
    render();
  }

  /* ==================== 5B. THE ALBUM OF LOVE ==================== */
  function initAlbumAndLightbox() {
    const images = cfg.gallery || [];
    if (!images.length) return;
    const grid = $("#album-grid");
    const toggleBtn = $("#album-toggle-btn");
    const INITIAL_COUNT = 5;
    let expanded = false;

    function renderGrid() {
      const visible = expanded ? images : images.slice(0, INITIAL_COUNT);
      grid.innerHTML = visible
        .map(
          (img, i) => `
          <button type="button" class="album-item${img.landscape ? " is-landscape" : ""}" data-open-photo="${i}" aria-label="Xem ảnh ${i + 1}">
            <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.caption || "Ảnh cưới")}" loading="${i < 3 ? "eager" : "lazy"}" />
          </button>`
        )
        .join("");

      if (images.length > INITIAL_COUNT) {
        toggleBtn.hidden = false;
        toggleBtn.textContent = expanded
          ? "Thu gọn bớt ảnh"
          : `Xem thêm toàn bộ ảnh cưới (+${images.length - INITIAL_COUNT} ảnh)`;
      } else {
        toggleBtn.hidden = true;
      }

      $$("[data-open-photo]", grid).forEach((btn) => {
        btn.addEventListener("click", () => openSharedLightbox(images, Number(btn.dataset.openPhoto)));
      });
    }

    toggleBtn.addEventListener("click", () => { expanded = !expanded; renderGrid(); });

    $$("[data-open-photo]").forEach((el) => {
      if (grid.contains(el)) return;
      el.addEventListener("click", () => {
        const imgEl = el.querySelector("img");
        const src = imgEl ? imgEl.getAttribute("src") : "";
        const matchedIdx = src ? images.findIndex((item) => item.src === src) : -1;
        openSharedLightbox(images, matchedIdx >= 0 ? matchedIdx : (Number(el.dataset.openPhoto) || 0));
      });
    });

    renderGrid();
  }

  /* ==================== 6. COMBINED RSVP & WISHES ==================== */
  function loadLocalWishes() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.WISHES) || "[]");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (_) {}
    return [];
  }

  function saveLocalWishes(list) {
    try { localStorage.setItem(STORAGE_KEYS.WISHES, JSON.stringify(list)); } catch (_) {}
  }

  function initCombinedRsvpAndWishes() {
    let remoteWishes = null;
    let localWishes = loadLocalWishes();

    const form = $("#combined-form");
    const nameInput = $("#guest-name-field");
    const countSelect = $("#guest-count-field");
    const sideSelect = $("#guest-side-field");
    const wishInput = $("#guest-wish-field");
    const extraRow = $("#attend-extra-row");
    const submitBtn = $("#combined-submit-btn");
    const feedback = $("#form-feedback");
    const listEl = $("#wishes-list");

    $$('input[name="attend-status"]', form).forEach((radio) => {
      radio.addEventListener("change", () => {
        extraRow.style.display = radio.value === "attending" && radio.checked ? "grid" : "none";
      });
    });

    function getDisplayWishes() {
      const defaults = (cfg.initialWishes || []).slice();
      if (Array.isArray(remoteWishes)) {
        const formatted = remoteWishes.map((w) => ({
          name: w.name,
          message: w.message,
          time: formatWishTime(w.created_at || w.time)
        }));
        return [...formatted, ...defaults];
      }
      return localWishes.length ? [...localWishes, ...defaults] : defaults;
    }

    function renderWishes() {
      listEl.innerHTML = getDisplayWishes()
        .map(
          (w) => `
          <article class="wish-card">
            <div class="wish-card-head">
              <span class="wish-author">${escapeHtml(w.name)}</span>
              <span class="wish-time">${escapeHtml(w.time || "")}</span>
            </div>
            <p class="wish-text">${escapeHtml(w.message)}</p>
          </article>`
        )
        .join("");
    }

    async function fetchRemoteWishes() {
      if (!canUseApi) return;
      try {
        const res = await fetch("/api/wishes", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.wishes)) {
          remoteWishes = data.wishes;
          renderWishes();
        }
      } catch (_) {}
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      const status = $('input[name="attend-status"]:checked', form).value;
      const guests = countSelect.value;
      const side = sideSelect.value;
      const message = wishInput.value.trim();

      if (!name) {
        feedback.textContent = "Vui lòng nhập họ và tên của bạn nhé!";
        feedback.hidden = false;
        return;
      }

      const origText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "ĐANG GỬI...";

      const rsvpPayload = { name, status, guests, side, note: message.slice(0, 200), updatedAt: new Date().toISOString() };
      if (canUseApi) {
        try {
          await fetch("/api/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(rsvpPayload)
          });
        } catch (_) {}
      }
      try { localStorage.setItem(STORAGE_KEYS.RSVP, JSON.stringify(rsvpPayload)); } catch (_) {}

      if (message) {
        let savedOnline = false;
        if (canUseApi) {
          try {
            const res = await fetch("/api/wishes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, message })
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data && data.ok) {
              savedOnline = true;
              remoteWishes = Array.isArray(data.wishes)
                ? data.wishes
                : [{ name, message, created_at: new Date().toISOString() }, ...(remoteWishes || [])];
            }
          } catch (_) {}
        }
        if (!savedOnline) {
          const now = new Date();
          const timeLabel = `${pad2(now.getHours())}:${pad2(now.getMinutes())} · ${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
          localWishes.unshift({ name, message, time: timeLabel });
          saveLocalWishes(localWishes);
        }
        renderWishes();
        wishInput.value = "";
      }

      feedback.textContent =
        status === "attending"
          ? `Cảm ơn ${name}! Gia đình nhà gái đã ghi nhận xác nhận tham dự${message ? " và lời chúc ngọt ngào" : ""} của bạn ♥`
          : `Cảm ơn ${name} đã gửi phản hồi${message ? " và lời chúc phúc" : ""} đến Thùy Duyên & Đình Toàn ♥`;
      feedback.hidden = false;
      showToast("Đã gửi thành công ♥");

      submitBtn.disabled = false;
      submitBtn.textContent = origText;
    });

    renderWishes();
    fetchRemoteWishes();
  }

  /* ==================== 7. GIFT MODAL (CÔ DÂU MẶC ĐỊNH) ==================== */
  function buildOfflineQrSvg(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff"/><rect x="20" y="20" width="54" height="54" rx="6" fill="none" stroke="#b95872" stroke-width="8"/><rect x="126" y="20" width="54" height="54" rx="6" fill="none" stroke="#b95872" stroke-width="8"/><rect x="20" y="126" width="54" height="54" rx="6" fill="none" stroke="#b95872" stroke-width="8"/><text x="100" y="108" text-anchor="middle" font-size="22" font-family="serif" fill="#933c55">${label}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function initGiftModal() {
    const modal = $("#gift-modal");
    const openBtn = $("#open-gift-btn");
    const panelsWrap = $("#gift-panels");
    const tabs = $$(".gift-tab", modal);
    let activeTab = "bride";

    function renderAccount(who) {
      const person = who === "bride" ? cfg.bride : cfg.groom;
      const bank = person.bank;
      const titleLabel = who === "bride" ? `Cô Dâu · ${person.fullName}` : `Chú Rể · ${person.fullName}`;
      const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bank.bankBin)}-${encodeURIComponent(bank.accountNumber)}-compact2.png?addInfo=${encodeURIComponent(bank.note || "")}&accountName=${encodeURIComponent(bank.accountName || "")}`;
      const fallbackQr = buildOfflineQrSvg(who === "bride" ? "TD" : "ĐT");

      panelsWrap.innerHTML = `
        <div class="gift-account-card">
          <div class="gift-qr-wrap">
            <img src="${qrUrl}" alt="Mã QR mừng cưới ${escapeHtml(person.fullName)}" onerror="this.onerror=null;this.src='${fallbackQr}'" />
          </div>
          <p class="gift-bank-name">${escapeHtml(bank.bankName)} (${escapeHtml(bank.bankCode)})</p>
          <p class="gift-owner">${escapeHtml(titleLabel)}</p>
          <div class="gift-acc-row">
            <span class="gift-acc-num">${escapeHtml(bank.accountNumber)}</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(bank.accountNumber)}">Sao chép</button>
          </div>
        </div>
      `;

      const copyBtn = $(".copy-btn", panelsWrap);
      copyBtn.addEventListener("click", () => {
        const val = copyBtn.dataset.copy;
        navigator.clipboard?.writeText(val).then(() => showToast(`Đã sao chép STK: ${val}`));
      });
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        activeTab = tab.dataset.giftTab;
        tabs.forEach((t) => {
          const isActive = t.dataset.giftTab === activeTab;
          t.classList.toggle("active", isActive);
          t.setAttribute("aria-selected", String(isActive));
        });
        renderAccount(activeTab);
      });
    });

    openBtn.addEventListener("click", () => {
      renderAccount(activeTab);
      modal.hidden = false;
      document.body.style.overflow = "hidden";
    });

    $$("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => { modal.hidden = true; document.body.style.overflow = ""; });
    });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) { modal.hidden = true; document.body.style.overflow = ""; }
    });
  }

  /* ==================== 8. MUSIC PLAYER ==================== */
  const MusicPlayer = (() => {
    let isPlaying = false;
    function updateUi() {
      const btn = $("#music-toggle-btn");
      const pill = $("#music-now-playing");
      const label = $("#music-track-label");
      if (btn) btn.classList.toggle("is-playing", isPlaying);
      if (label && cfg.music && cfg.music.trackTitle) label.textContent = cfg.music.trackTitle;
      if (pill) pill.hidden = !isPlaying;
    }
    function start() {
      if (isPlaying) return;
      const audioEl = $("#bg-audio");
      const customUrl = (cfg.music && cfg.music.customAudioUrl || "").trim();
      if (!audioEl || !customUrl) return;
      if (audioEl.getAttribute("src") !== customUrl) audioEl.setAttribute("src", customUrl);
      const rawVol = cfg.music && typeof cfg.music.volume === "number" ? cfg.music.volume : 65;
      audioEl.volume = Math.min(1, Math.max(0, rawVol > 1 ? rawVol / 100 : rawVol));
      isPlaying = true;
      updateUi();
      const p = audioEl.play();
      if (p && typeof p.catch === "function") p.catch(() => { isPlaying = false; updateUi(); });
    }
    function stop() {
      isPlaying = false;
      updateUi();
      const audioEl = $("#bg-audio");
      if (audioEl) audioEl.pause();
    }
    return { start, stop, toggle: () => (isPlaying ? stop() : start()) };
  })();

  /* ==================== 9. ENVELOPE, PETALS & REVEAL ==================== */
  function initEnvelope() {
    const screen = $("#envelope-screen");
    $("#open-envelope-btn").addEventListener("click", () => {
      screen.classList.add("is-opening");
      document.body.classList.remove("envelope-locked");
      if (cfg.music && cfg.music.autoPlayOnOpen) MusicPlayer.start();
      setTimeout(() => { screen.classList.add("is-hidden"); triggerVisibleReveals(); }, 600);
    });
    $("#replay-envelope-btn").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      screen.classList.remove("is-hidden", "is-opening");
      document.body.classList.add("envelope-locked");
    });
    $("#music-toggle-btn").addEventListener("click", () => MusicPlayer.toggle());
  }

  function initFallingPetals() {
    const canvas = $("#petals-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const colors = ["#f5c5d2", "#e8a5b8", "#f3d5dd", "#e2b8c4"];
    let w = 0, h = 0;
    function resize() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }
    function makePetal(randomY) {
      return { x: Math.random() * w, y: randomY ? Math.random() * h : -18, rx: 4 + Math.random() * 4, ry: 2.5 + Math.random() * 2.8, vy: 0.42 + Math.random() * 0.6, vx: -0.28 + Math.random() * 0.56, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.022, phase: Math.random() * Math.PI * 2, color: colors[Math.floor(Math.random() * colors.length)], alpha: 0.34 + Math.random() * 0.38 };
    }
    resize();
    window.addEventListener("resize", resize);
    const petals = Array.from({ length: window.innerWidth < 600 ? 12 : 20 }, () => makePetal(true));
    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (const p of petals) {
        p.phase += 0.014; p.y += p.vy; p.x += p.vx + Math.sin(p.phase) * 0.38; p.rot += p.vrot;
        if (p.y > h + 20 || p.x < -25 || p.x > w + 25) Object.assign(p, makePetal(false));
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function initScrollReveal() {
    const els = $$(".reveal");
    if (!("IntersectionObserver" in window)) { els.forEach((el) => el.classList.add("is-visible")); return; }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); obs.unobserve(entry.target); } });
    }, { threshold: 0.1 });
    els.forEach((el) => obs.observe(el));
  }

  function triggerVisibleReveals() {
    $$(".reveal").forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight * 0.95) el.classList.add("is-visible"); });
  }

  document.addEventListener("DOMContentLoaded", () => {
    hydrateInvitation();
    initLightboxControls();
    initLoveStory();
    initAlbumAndLightbox();
    initCountdown();
    initAddToCalendar();
    initCombinedRsvpAndWishes();
    initGiftModal();
    initEnvelope();
    initFallingPetals();
    initScrollReveal();
    triggerVisibleReveals();
  });
})();
