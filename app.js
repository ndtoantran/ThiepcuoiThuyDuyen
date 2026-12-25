/**
 * THIỆP CƯỚI NHÀ GÁI (LỄ VU QUY) — BỐ CỤC 1:1 MẪU TEMPLATE 29 (TONE HỒNG + TÍM + BE)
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
    const guestName = urlGuest || "Quý Khách";
    $("#main-guest-name").textContent = guestName;

    // Mặt ngoài bao thiệp
    $('[data-cover="day"]').textContent = fullDate.slice(0, 5);
    $('[data-cover="year"]').textContent = cfg.reception.year;
    const coverGuest = $('[data-cover="guest"]');
    coverGuest.textContent = guestName;
    // Tên khách dài thì thu chữ lại cho vừa một dòng
    if (guestName.length > 24) coverGuest.style.fontSize = `${Math.max(14, Math.round((26 * 24) / guestName.length))}px`;
    if (urlGuest) {
      const nameField = $("#guest-name-field");
      if (nameField) nameField.value = urlGuest;
    }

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
      .join('<svg class="t29-calla" viewBox="0 0 40 80" aria-hidden="true"><use href="#calla-pair" /></svg>');

    $("#ceremony-time-line").textContent = `ĐƯỢC TỔ CHỨC VÀO LÚC ${cfg.ceremony.time} - ${cfg.ceremony.weekday.toUpperCase()}`;
    $("#ceremony-lunar").textContent = `(${cfg.ceremony.lunarText.toUpperCase()})`;
    $("#ceremony-place-title").textContent = cfg.ceremony.placeTitle;
    $("#ceremony-place-addr").textContent = cfg.ceremony.placeAddress.toUpperCase();
    $("#ceremony-map-link").href = cfg.ceremony.mapUrl;

    $("#reception-time-line").textContent = `ĐƯỢC TỔ CHỨC VÀO LÚC ${cfg.reception.banquetTime} - ${cfg.reception.banquetWeekday.toUpperCase()}`;
    $("#reception-lunar").textContent = `(${cfg.reception.banquetLunarText.toUpperCase()})`;
    $("#venue-name").textContent = cfg.reception.venueName;
    $("#venue-address").textContent = cfg.reception.venueAddress.toUpperCase();
    $("#directions-link").href = cfg.reception.googleMapsUrl;
  }

  /* ==================== 2. COUNTDOWN ==================== */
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

  /* ==================== 3. ADD TO CALENDAR (.ICS) ==================== */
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

  /* ==================== 4. SHARED LIGHTBOX ==================== */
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

  /* ==================== 5. CÂU CHUYỆN TÌNH YÊU ==================== */
  // Ảnh ở vị trí trước "shown" đã hiện rồi thì giữ nguyên, ảnh mới thì hiện dần khi cuộn tới
  const photoAnim = (i, shown) => `data-anim="photo"${i < shown ? ' style="transition: none"' : ""}`;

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
    let shown = 0;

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
                <button type="button" class="story-photo-btn${isWide ? " is-wide" : ""}" data-story-photo="${baseIdx + pIdx}" ${photoAnim(baseIdx + pIdx, shown)} aria-label="${escapeHtml(p.caption || ch.title)}">
                  <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.caption || ch.title)}" loading="lazy" />
                </button>`;
            })
            .join("");

          return `
            <article class="story-chapter">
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
          ? "THU GỌN CÂU CHUYỆN"
          : `XEM TIẾP CÂU CHUYỆN (+${chapters.length - INITIAL_CHAPTERS} CHƯƠNG)`;
      } else {
        toggleBtn.hidden = true;
      }

      const photoBtns = $$("[data-story-photo]", wrap);
      watchReveal(photoBtns, shown);
      shown = photoBtns.length;
      photoBtns.forEach((btn) => {
        btn.addEventListener("click", () => openSharedLightbox(flatStoryPhotos, Number(btn.dataset.storyPhoto) || 0));
      });
    }

    toggleBtn.addEventListener("click", () => { expanded = !expanded; render(); });
    render();
  }

  /* ==================== 6. THE ALBUM OF LOVE (6 ẢNH DỌC ĐẦU + XEM THÊM) ==================== */
  function initAlbumAndLightbox() {
    const images = cfg.gallery || [];
    if (!images.length) return;
    const grid = $("#album-grid");
    const toggleBtn = $("#album-toggle-btn");
    const INITIAL_COUNT = 6;
    let expanded = false;
    let shown = 0;

    function renderGrid() {
      const visible = expanded ? images : images.slice(0, INITIAL_COUNT);
      grid.innerHTML = visible
        .map(
          (img, i) => `
          <button type="button" class="album-item${img.landscape ? " is-landscape" : ""}" data-open-photo="${i}" ${photoAnim(i, shown)} aria-label="Xem ảnh ${i + 1}">
            <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.caption || "Ảnh cưới")}" loading="${i < 4 ? "eager" : "lazy"}" />
          </button>`
        )
        .join("");

      if (images.length > INITIAL_COUNT) {
        toggleBtn.hidden = false;
        toggleBtn.textContent = expanded
          ? "THU GỌN BỚT ẢNH"
          : `XEM THÊM TOÀN BỘ ẢNH CƯỚI (+${images.length - INITIAL_COUNT} ẢNH)`;
      } else {
        toggleBtn.hidden = true;
      }

      const photoBtns = $$("[data-open-photo]", grid);
      watchReveal(photoBtns, shown);
      shown = photoBtns.length;
      photoBtns.forEach((btn) => {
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

  /* ==================== 7. FORM PILL RSVP & WISHES ==================== */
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
    const relationInput = $("#guest-relation-field");
    const wishInput = $("#guest-wish-field");
    const statusSelect = $("#attend-status-field");
    const submitBtn = $("#combined-submit-btn");
    const feedback = $("#form-feedback");
    const listEl = $("#wishes-list");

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
      const side = relationInput.value.trim() || "Khách Nhà Gái";
      const message = wishInput.value.trim();
      const status = statusSelect.value;

      if (!name) {
        feedback.textContent = "Vui lòng nhập tên của bạn nhé!";
        feedback.hidden = false;
        return;
      }

      if (!status) {
        feedback.textContent = "Bạn vui lòng chọn có tham dự hay không nhé!";
        feedback.hidden = false;
        statusSelect.focus();
        return;
      }

      const origText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "ĐANG GỬI...";

      const rsvpPayload = { name, status, guests: status === "attending" ? 1 : 0, side, note: message.slice(0, 200), updatedAt: new Date().toISOString() };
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

  /* ==================== 8. GIFT MODAL (CÔ DÂU MẶC ĐỊNH) ==================== */
  function buildOfflineQrSvg(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff"/><rect x="20" y="20" width="54" height="54" rx="6" fill="none" stroke="#86527f" stroke-width="8"/><rect x="126" y="20" width="54" height="54" rx="6" fill="none" stroke="#86527f" stroke-width="8"/><rect x="20" y="126" width="54" height="54" rx="6" fill="none" stroke="#86527f" stroke-width="8"/><text x="100" y="108" text-anchor="middle" font-size="22" font-family="serif" fill="#5a3759">${label}</text></svg>`;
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

  /* ==================== 9. MUSIC & CURTAIN OPENING ==================== */
  const MusicPlayer = (() => {
    let isPlaying = false;
    let pillTimer = null;

    /* --- Trình phát YouTube (luôn hiện khi đang phát, tắt nhạc thì ẩn) --- */
    const music = cfg.music || {};
    const ytId = (music.youtubeId || "").trim();
    const ytFrom = Number(music.youtubeStart) || 0;
    const ytTo = Number(music.youtubeEnd) || 0;
    const ytVol = typeof music.volume === "number" ? music.volume : 65;
    let yt = null;
    let ytReady = false;
    let wanted = false; // khách muốn nghe nhưng video chưa sẵn sàng
    let hintTimer = null;

    const ytLabel = (text) => { $("#yt-label").textContent = text; };

    function ytPlay() {
      wanted = true;
      $("#yt-box").classList.remove("is-off");
      ytLabel(`♪ ${music.trackTitle || ""}`);
      if (ytReady) yt.playVideo();
      // Điện thoại chặn tự phát thì nhắc khách bấm vào video
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => { if (wanted && !isPlaying) ytLabel("Chạm video để nghe nhạc"); }, 4000);
    }

    function ytStop() {
      wanted = false;
      clearTimeout(hintTimer);
      if (ytReady) yt.pauseVideo();
      $("#yt-box").classList.add("is-off");
      isPlaying = false;
      updateUi();
    }

    // Lặp lại đoạn đã chọn, to dần lúc vào và nhỏ dần lúc hết
    function ytTick() {
      if (!isPlaying) return;
      const t = yt.getCurrentTime();
      if (ytTo && (t >= ytTo || t < ytFrom - 2)) { yt.seekTo(ytFrom, true); return; }
      const fade = Math.min(1, (t - ytFrom) / 2, ytTo ? (ytTo - t) / 3 : 1);
      yt.setVolume(Math.round(ytVol * Math.max(0.05, fade)));
    }

    function initYoutube() {
      if (!ytId) return;
      $("#yt-box").hidden = false;
      $("#yt-box").classList.add("is-off");
      $("#yt-close").addEventListener("click", (e) => { e.stopPropagation(); ytStop(); });
      window.onYouTubeIframeAPIReady = () => {
        yt = new window.YT.Player("yt-player", {
          width: 200,
          height: 200,
          videoId: ytId,
          playerVars: { start: ytFrom, playsinline: 1, rel: 0 },
          events: {
            onReady: () => { ytReady = true; if (wanted) yt.playVideo(); },
            onStateChange: ({ data }) => {
              if (data === 0 && wanted) { yt.seekTo(ytFrom, true); yt.playVideo(); return; }
              if (data !== 1 && data !== 2) return;
              isPlaying = data === 1;
              if (isPlaying) { wanted = true; ytLabel(`♪ ${music.trackTitle || ""}`); }
              updateUi();
            },
            onError: ytStop
          }
        });
        setInterval(ytTick, 250);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }

    function updateUi() {
      const btn = $("#music-toggle-btn");
      const pill = $("#music-now-playing");
      const label = $("#music-track-label");
      if (btn) btn.classList.toggle("is-playing", isPlaying);
      if (label && cfg.music && cfg.music.trackTitle) label.textContent = cfg.music.trackTitle;
      // Tên bài hát chỉ hiện vài giây để không che chữ
      clearTimeout(pillTimer);
      if (pill && !ytId) {
        pill.hidden = !isPlaying;
        if (isPlaying) pillTimer = setTimeout(() => { pill.hidden = true; }, 4000);
      }
    }
    function start() {
      if (isPlaying) return;
      if (ytId) { ytPlay(); return; }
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
      if (ytId) { ytStop(); return; }
      isPlaying = false;
      updateUi();
      const audioEl = $("#bg-audio");
      if (audioEl) audioEl.pause();
    }
    return { initYoutube, start, stop, toggle: () => (isPlaying ? stop() : start()) };
  })();

  function initCurtain() {
    const screen = $("#curtain-screen");
    const root = document.documentElement;
    let opened = false;

    // Nửa phải dùng lại đúng nội dung nửa trái để khi mở thiệp tách đôi liền mạch
    $(".t29-curtain-right", screen).prepend($(".cover-face", screen).cloneNode(true));

    // Đợi font tải xong mới hiện chữ (tối đa 2 giây) để chữ không bị nhảy
    const showCover = () => screen.classList.add("is-ready");
    setTimeout(showCover, 2000);
    if (document.fonts && document.fonts.load) {
      Promise.all(["Whisper", "Prata", "Montserrat", "Pinyon Script"].map((f) => document.fonts.load(`20px "${f}"`, "Đình Toàn 21")))
        .then(showCover, showCover);
    }

    // Chờ khách chạm mới mở: khóa cuộn và luôn bắt đầu từ đầu thiệp
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, behavior: "instant" });
    root.classList.add("is-closed");

    function openNow() {
      if (opened) return;
      opened = true;
      document.removeEventListener("click", openNow);
      root.classList.remove("is-closed");
      screen.classList.add("is-opening");
      if (cfg.music && cfg.music.autoPlayOnOpen) MusicPlayer.start();
      initScrollReveal();
      setTimeout(() => {
        screen.classList.add("is-hidden");
        initAutoScroll();
      }, 4600);
    }

    // Tải sẵn trình phát để khách chạm là nghe được ngay
    MusicPlayer.initYoutube();

    // Chạm dấu sáp hoặc bất kỳ đâu trên màn hình đều mở (trừ nút nhạc)
    document.addEventListener("click", openNow);

    $("#music-toggle-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      MusicPlayer.toggle();
    });
  }

  /* ==================== 10. THIỆP TỰ CHẠY (TỰ CUỘN XUỐNG) ==================== */
  function initAutoScroll() {
    const opt = cfg.autoScroll || {};
    if (!opt.enabled) return;
    const speed = Number(opt.speed) || 55;
    const resumeMs = (Number(opt.resumeAfter) || 3.5) * 1000;
    let pos = window.scrollY;
    let last = 0;
    let touching = false;
    let pausedUntil = performance.now() + 600;
    let done = false;

    const pause = () => { pausedUntil = performance.now() + resumeMs; };
    const stop = () => { done = true; };

    window.addEventListener("wheel", pause, { passive: true });
    window.addEventListener("keydown", pause);
    window.addEventListener("pointerdown", pause, { passive: true });
    window.addEventListener("touchstart", () => { touching = true; pause(); }, { passive: true });
    ["touchend", "touchcancel"].forEach((ev) =>
      window.addEventListener(ev, (e) => { touching = e.touches.length > 0; pause(); }, { passive: true }));
    // Đang tạm dừng mà trang vẫn trôi theo đà vuốt thì chờ thêm
    window.addEventListener("scroll", () => { if (performance.now() < pausedUntil) pause(); }, { passive: true });
    // Khách bắt đầu điền form thì dừng hẳn
    $("#combined-form").addEventListener("focusin", stop);

    function step(now) {
      if (done) return;
      const dt = Math.min(now - last, 250);
      last = now;
      const popupOpen = !$("#lightbox").hidden || !$("#gift-modal").hidden;
      if (popupOpen) pause();
      if (touching || now < pausedUntil) {
        pos = window.scrollY;
      } else {
        if (Math.abs(window.scrollY - pos) > 3) pos = window.scrollY;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        pos = Math.min(pos + (speed * dt) / 1000, max);
        window.scrollTo({ top: pos, behavior: "instant" });
        if (pos >= max - 1) return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* Mỗi chữ / ảnh tự hiện khi cuộn tới (zoom, trượt trái / phải / lên / xuống) */
  let revealObserver = null;

  // Ảnh chưa tải xong thì đợi tải xong mới hiện, để khách thấy được hiệu ứng
  function reveal(el) {
    const img = el.matches("img") ? el : $("img", el);
    const show = () => el.classList.add("is-visible");
    if (!img || img.complete) { show(); return; }
    img.addEventListener("load", show, { once: true });
    img.addEventListener("error", show, { once: true });
  }

  // Trước khi mở thiệp chưa theo dõi gì; mở xong initScrollReveal gom tất cả
  function watchReveal(els, shown = 0) {
    els.forEach((el, i) => {
      if (i < shown) el.classList.add("is-visible");
      else if (revealObserver) revealObserver.observe(el);
    });
  }

  function initScrollReveal() {
    if (revealObserver) return;
    const els = $$("[data-anim]");
    if (!("IntersectionObserver" in window)) {
      revealObserver = { observe: reveal };
    } else {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          reveal(entry.target);
          revealObserver.unobserve(entry.target);
        });
      }, { rootMargin: "0px 0px -6% 0px" });
    }
    watchReveal(els);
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
    initCurtain();
  });
})();
