/* Akademi Al-Qur'an 3-dalam-1 PWA — Unified Engine */
(function () {
  'use strict';

  const LESSONS = window.LESSONS || [];
  const LETTERS_29 = window.LETTERS_29 || [];
  const QUIZ_MODULES = window.QUIZ_MODULES || [];
  const QUIZ_DATA = window.QUIZ_DATA || [];
  const HUSARY_SURAHS = window.HUSARY_SURAHS || {};
  const TUHFAH = window.TUHFAH_DATA || { sections: [], baits: [] };
  const MAQAMS = window.MAQAMS || [];

  // ===== GLOBAL STATE =====
  let activePillar = 'tajwid';
  let activeTajwidTab = 'asas';
  let activeTuhfahTab = 'infografik';
  let activeMaqamTab = 'studio';

  let arScale = 1.0;
  let msScale = 1.0;
  let slideMode = false;
  let slideIdx = { asas: 0, lanjutan: 0 };
  let selectedLet = 0;

  const QUIZ_STORAGE_KEY = 'alquran3in1_quiz_v2';
  let quizState = loadQuizState();
  let moduleSchemaOpen = {};
  let quizDragItem = null;
  let husaryPlayer = null;
  let showTasykil = true;
  let tuhfahLangMode = 'bilingual';

  // Maqam state
  let currentMaqamIdx = 0;
  let selectedScaleIdx = 0;
  let audioCtx = null;
  let quizTargetIdx = 0;
  let quizTotal = 0;
  let quizCorrect = 0;
  let quizAnswered = false;

  // Tuhfah YouTube Nazam Player state (Video #2: RUANG EKSPRESIKU, 8:28 = 508s)
  const NAZAM_VIDEO_ID = 'nWLEbNMmmQI';
  const NAZAM_DURATION = 508;
  const TIMINGS_STORAGE_KEY = 'alquran3in1_tuhfah_timings_nWLEbNMmmQI_v3';

  let ytPlayer = null;
  let ytReady = false;
  let ytApiLoaded = false;
  const ytApiCallbacks = [];

  // Al-Fatihah 7 Maqam YouTube Player state (Ust. Fahmi Asraf — Riyasah TV, 8:53 = 533s)
  const FATIHAH_VIDEO_ID = 'mzWcqGum-ZY';
  const FATIHAH_DURATION = 533;
  const FATIHAH_STORAGE_KEY = 'alquran3in1_fatihah_7maqam_mzWcqGumZY_v2';
  const FATIHAH_MAQAM_META = [
    { order: 1, key: 'bayyati',  studioIdx: 0, name: 'Bayyati',  arab: 'الْبَيَّاتِي',  defaultStart: 0 },
    { order: 2, key: 'nahawand', studioIdx: 3, name: 'Nahawand', arab: 'النَّهَوَنْد',  defaultStart: 75 },
    { order: 3, key: 'hijaz',    studioIdx: 2, name: 'Hijaz',    arab: 'الْحِجَاز',     defaultStart: 150 },
    { order: 4, key: 'rast',     studioIdx: 4, name: 'Rast',     arab: 'الرَّاسْت',     defaultStart: 225 },
    { order: 5, key: 'saba',     studioIdx: 1, name: 'Soba',     arab: 'الصَّبَا',      defaultStart: 300 },
    { order: 6, key: 'sikah',    studioIdx: 5, name: 'Sikah',    arab: 'السِّيكَاه',    defaultStart: 375 },
    { order: 7, key: 'jiharkah', studioIdx: 6, name: 'Jiharkah', arab: 'الْجِهَارْكَاه', defaultStart: 450 }
  ];
  let fatihahStarts = FATIHAH_MAQAM_META.map(x => x.defaultStart);
  let ytFatihahPlayer = null;
  let ytFatihahReady = false;
  let fatihahActiveIdx = 0;
  let fatihahLoopOne = false;
  let fatihahSingleSlice = null; // { idx, start, end } -> auto-stops at end of that maqam!
  let fatihahInlineOpen = false;
  let fatihahCompact = true;
  let fatihahSyncOpen = false;
  let fatihahWatcher = null;
  let pendingFatihahIdx = null;
  let nazamLoopAll = true;
  let nazamLoopA = null;
  let nazamLoopB = null;
  let nazamAbTimer = null;
  let nazamCompact = true;

  // Per-bait playback & Tap-Sync state
  let baitStarts = [];         // 61 start timestamps in seconds (index 0 = Bait 1)
  let baitWindows = null;      // Optional 61 exact [start, end] pairs (when using baked calibration)
  let baitCalibratedCount = 0; // How many baits have been explicitly calibrated
  let activeBaitNo = null;     // Currently highlighted/playing bait (1..61)
  let singleBaitMode = null;   // { no, start, end, loop } when playing a single bait
  let tapSyncOpen = false;
  let tapSyncCursor = 0;       // 0..60 index of next bait to mark
  let pendingPlayBait = null;  // Queued bait play if clicked before YT API is ready

  // ===== PREFERENCES & GLOBAL CONTROLS =====
  function initPrefs() {
    try {
      if (localStorage.getItem('alquran3in1_theme') === 'dark') {
        document.body.classList.add('dark');
      }
      const savedAr = parseFloat(localStorage.getItem('alquran3in1_ar_scale'));
      if (savedAr >= 0.85 && savedAr <= 2.2) {
        arScale = savedAr;
        msScale = Math.min(1.45, Math.max(0.85, +(1.0 + (savedAr - 1.0) * 0.5).toFixed(2)));
      }
      const savedPillar = localStorage.getItem('alquran3in1_pillar');
      if (savedPillar && ['tajwid', 'tuhfah', 'maqam'].includes(savedPillar)) {
        activePillar = savedPillar;
      }
      const savedTuhfahLang = localStorage.getItem('alquran3in1_tuhfah_lang');
      if (savedTuhfahLang && ['bilingual', 'melayu', 'arab'].includes(savedTuhfahLang)) {
        tuhfahLangMode = savedTuhfahLang;
      }
    } catch (_) {}
    applyScale();
    applyTuhfahLangMode();
  }

  function applyTuhfahLangMode() {
    document.body.classList.toggle('tuhfah-hide-arab', tuhfahLangMode === 'melayu');
    document.body.classList.toggle('tuhfah-hide-melayu', tuhfahLangMode === 'arab');
    document.querySelectorAll('.tuhfah-lang-btn').forEach(btn => {
      const act = btn.dataset.tlang === tuhfahLangMode;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-pressed', String(act));
    });
  }

  window.setTuhfahLangMode = function (mode) {
    if (!['bilingual', 'melayu', 'arab'].includes(mode)) return;
    tuhfahLangMode = mode;
    try { localStorage.setItem('alquran3in1_tuhfah_lang', mode); } catch (_) {}
    applyTuhfahLangMode();
  };

  function applyScale() {
    document.documentElement.style.setProperty('--ar-scale', arScale);
    document.documentElement.style.setProperty('--ms-scale', msScale);
    const badge = document.getElementById('scaleBadge');
    if (badge) badge.textContent = `Saiz: ${Math.round(arScale * 100)}%`;
    try { localStorage.setItem('alquran3in1_ar_scale', String(arScale)); } catch (_) {}
  }

  window.changeScale = function (d) {
    arScale = Math.min(2.20, Math.max(0.85, +(arScale + d).toFixed(2)));
    msScale = Math.min(1.45, Math.max(0.85, +(msScale + d * 0.5).toFixed(2)));
    applyScale();
  };

  window.toggleTheme = function () {
    const isDark = document.body.classList.toggle('dark');
    try { localStorage.setItem('alquran3in1_theme', isDark ? 'dark' : 'light'); } catch (_) {}
  };

  window.toggleSlideMode = function () {
    slideMode = !slideMode;
    const btn = document.getElementById('btnSlide');
    if (btn) btn.textContent = `Paparan: ${slideMode ? 'SLAID' : 'SENARAI'}`;
    renderLessons('asas');
    renderLessons('lanjutan');
  };

  window.toggleTasykil = function () {
    showTasykil = !showTasykil;
    const btn = document.getElementById('btnTasykil');
    if (btn) {
      btn.textContent = showTasykil ? 'Tasykil: HIDUP' : 'Tasykil: MATI';
      btn.classList.toggle('active', !showTasykil);
    }
    renderTuhfahBaits();
  };

  function smartScrollToY(targetY) {
    const clamped = Math.max(0, Math.round(targetY));
    const dist = Math.abs(clamped - window.scrollY);
    window.scrollTo({ top: clamped, behavior: dist > 2200 ? 'instant' : 'smooth' });
  }

  function scrollToSectionElement(el) {
    if (!el) return;
    requestAnimationFrame(() => {
      const topbar = document.querySelector('.topbar');
      const headerH = topbar ? topbar.getBoundingClientRect().height : 64;
      const y = el.getBoundingClientRect().top + window.scrollY;
      smartScrollToY(y - headerH - 12);
    });
  }

  window.goHomeFrontpage = function () {
    stopSpeech();
    stopHusaryAudio();
    pauseMaqamDeck();
    pauseNazamPlayer();
    pauseFatihahPlayer();
    switchPillar('tajwid', false);
    switchTajwidTab('asas', false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // ===== PILLAR & SUB-TAB NAVIGATION =====
  window.switchPillar = function (pillar, shouldScroll = true) {
    activePillar = pillar;
    try { localStorage.setItem('alquran3in1_pillar', pillar); } catch (_) {}

    document.querySelectorAll('.pillar-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.pillar === pillar);
    });
    ['tajwid', 'tuhfah', 'maqam'].forEach(p => {
      const el = document.getElementById('pillar-' + p);
      if (el) el.classList.toggle('hidden', p !== pillar);
    });

    // Contextual header controls & voice strip
    const voiceStrip = document.getElementById('voiceStrip');
    if (voiceStrip) voiceStrip.classList.toggle('hidden', pillar === 'maqam');

    const btnSlide = document.getElementById('btnSlide');
    if (btnSlide) btnSlide.classList.toggle('hidden', pillar !== 'tajwid');

    const btnTasykil = document.getElementById('btnTasykil');
    if (btnTasykil) btnTasykil.classList.toggle('hidden', pillar !== 'tuhfah');

    const btnLoop = document.getElementById('btnLoop');
    if (btnLoop) btnLoop.classList.toggle('hidden', pillar !== 'maqam');

    // Stop conflicting audio smoothly when leaving audio pillars
    if (pillar === 'maqam') {
      stopSpeech();
      stopHusaryAudio();
      pauseNazamPlayer();
      if (activeMaqamTab === 'fatihah') ensureFatihahPlayer();
    } else if (pillar === 'tuhfah') {
      pauseMaqamDeck();
      pauseFatihahPlayer();
      ensureNazamPlayer();
    } else {
      pauseMaqamDeck();
      pauseNazamPlayer();
      pauseFatihahPlayer();
    }
    if (shouldScroll) {
      const el = document.getElementById('pillar-' + pillar);
      scrollToSectionElement(el);
    }
    if (typeof syncMobileNavDrawerState === 'function') syncMobileNavDrawerState();
  };

  window.switchTajwidTab = function (tab, shouldScroll = true) {
    activeTajwidTab = tab;
    document.querySelectorAll('#nav-tajwid .tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    ['asas', 'lanjutan', 'infografik', 'huruf', 'kuiz', 'qul'].forEach(sec => {
      const el = document.getElementById('sec-' + sec);
      if (el) el.classList.toggle('hidden', sec !== tab);
    });
    if (tab === 'qul') {
      const box = document.getElementById('husarySurahBox');
      if (box && !box.innerHTML.trim()) loadHusarySurah('001');
    }
    if (shouldScroll) {
      scrollToSectionElement(document.getElementById('sec-' + tab));
    }
    if (typeof syncMobileNavDrawerState === 'function') syncMobileNavDrawerState();
  };

  window.switchTuhfahTab = function (tab, shouldScroll = true) {
    activeTuhfahTab = tab;
    document.querySelectorAll('#nav-tuhfah .tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    ['infografik', 'matan'].forEach(t => {
      const el = document.getElementById('tuhfah-tab-' + t);
      if (el) el.classList.toggle('hidden', t !== tab);
    });
    if (shouldScroll) {
      scrollToSectionElement(document.getElementById('tuhfah-tab-' + tab));
    }
    if (typeof syncMobileNavDrawerState === 'function') syncMobileNavDrawerState();
  };

  function updateFatihahWrapperVisibility() {
    const wrap = document.getElementById('fatihahDeckWrapper');
    const closeBtn = document.getElementById('btnFatihahClose');
    if (!wrap) return;
    const show = (activeMaqamTab === 'fatihah') || (activeMaqamTab === 'studio' && fatihahInlineOpen);
    wrap.classList.toggle('hidden', !show);
    if (closeBtn) closeBtn.classList.toggle('hidden', activeMaqamTab !== 'studio');
  }

  window.switchMaqamTab = function (tab, shouldScroll = true) {
    activeMaqamTab = tab;
    document.querySelectorAll('#nav-maqam .tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    ['studio', 'fatihah', 'scale', 'quiz', 'matrix'].forEach(t => {
      const el = document.getElementById('maqam-tab-' + t);
      if (el) el.classList.toggle('hidden', t !== tab);
    });
    updateFatihahWrapperVisibility();
    if (tab === 'fatihah') {
      pauseMaqamDeck();
      ensureFatihahPlayer();
    } else if (tab !== 'studio') {
      pauseFatihahPlayer();
    }
    if (shouldScroll) {
      scrollToSectionElement(document.getElementById('maqam-tab-' + tab));
    }
    if (typeof syncMobileNavDrawerState === 'function') syncMobileNavDrawerState();
  };

  // ===== UNIFIED AUDIO ARBITRATION =====
  function pauseMaqamDeck() {
    const mainAud = document.getElementById('mainAudio');
    if (mainAud && !mainAud.paused) mainAud.pause();
  }

  function pauseNazamPlayer() {
    try {
      if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') {
        ytPlayer.pauseVideo();
      }
    } catch (_) {}
  }

  function pauseFatihahPlayer() {
    try {
      if (ytFatihahPlayer && ytFatihahReady && typeof ytFatihahPlayer.pauseVideo === 'function') {
        ytFatihahPlayer.pauseVideo();
      }
    } catch (_) {}
  }

  function loadYouTubeApiOnce(cb) {
    if (window.YT && window.YT.Player) {
      cb();
      return;
    }
    ytApiCallbacks.push(cb);
    if (!ytApiLoaded) {
      ytApiLoaded = true;
      window.onYouTubeIframeAPIReady = function () {
        while (ytApiCallbacks.length) {
          const fn = ytApiCallbacks.shift();
          try { fn(); } catch (_) {}
        }
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
  }

  // ===== TUHFAH 61-BAIT YOUTUBE NAZAM PLAYER & TAP-SYNC ENGINE =====
  function buildDefaultBaitStarts() {
    // Smart even spread across 508s (intro ~12s, ~8.0s per bait) until calibrated
    const arr = [];
    const intro = 12.0;
    const step = (NAZAM_DURATION - intro - 6.0) / 61;
    for (let i = 0; i < 61; i++) {
      arr.push(+(intro + i * step).toFixed(1));
    }
    return arr;
  }

  function loadBaitTimings() {
    if (Array.isArray(window.TUHFAH_WINDOWS) && window.TUHFAH_WINDOWS.length === 61) {
      baitWindows = window.TUHFAH_WINDOWS.map(w => [w[0], w[1]]);
      baitStarts = baitWindows.map(w => w[0]);
      baitCalibratedCount = 61;
    } else if (Array.isArray(window.TUHFAH_TIMINGS) && window.TUHFAH_TIMINGS.length === 61) {
      baitWindows = null;
      baitStarts = window.TUHFAH_TIMINGS.slice();
      baitCalibratedCount = 61;
    } else {
      baitWindows = null;
      baitStarts = buildDefaultBaitStarts();
      baitCalibratedCount = 0;
    }
    try {
      const raw = localStorage.getItem(TIMINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.starts) && parsed.starts.length === 61) {
          baitWindows = null;
          baitStarts = parsed.starts;
          baitCalibratedCount = parsed.calibratedCount || 61;
        }
      }
    } catch (_) {}
  }

  function saveBaitTimings() {
    baitWindows = null;
    try {
      localStorage.setItem(TIMINGS_STORAGE_KEY, JSON.stringify({
        videoId: NAZAM_VIDEO_ID,
        calibratedCount: baitCalibratedCount,
        starts: baitStarts
      }));
    } catch (_) {}
  }

  function getBaitWindow(no) {
    const idx = Math.max(0, Math.min(60, no - 1));
    if (baitWindows && baitWindows[idx]) {
      return { start: baitWindows[idx][0], end: baitWindows[idx][1] };
    }
    const start = baitStarts[idx] ?? 0;
    const nextStart = idx < 60 ? baitStarts[idx + 1] : Math.min(NAZAM_DURATION, start + 11.0);
    let endTrim = 0.4;
    if (no >= 2 && no <= 4) endTrim = 0.9;
    else if (no >= 61) endTrim = 0.0;
    const rawEnd = nextStart > start + 1.2 ? nextStart : Math.min(NAZAM_DURATION, start + 8.0);
    const end = Math.max(start + 1.5, +(rawEnd - endTrim).toFixed(1));
    return { start, end };
  }

  function findBaitAtTime(sec) {
    if (sec < (baitStarts[0] ?? 0) - 0.5) return null;
    let found = 1;
    for (let i = 0; i < baitStarts.length; i++) {
      if (sec >= baitStarts[i] - 0.15) found = i + 1;
      else break;
    }
    return found;
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function highlightActiveBaitCard(no, shouldScroll) {
    if (activeBaitNo === no) return;
    activeBaitNo = no;
    document.querySelectorAll('.bait-card.playing-bait').forEach(el => el.classList.remove('playing-bait'));
    if (no) {
      const card = document.getElementById('bait-card-' + no);
      if (card) {
        card.classList.add('playing-bait');
        if (shouldScroll && activePillar === 'tuhfah' && activeTuhfahTab === 'matan') {
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }
  }

  function updateNazamAbStatus() {
    const el = document.getElementById('nazamAbStatus');
    if (!el) return;
    if (!navigator.onLine) {
      el.innerHTML = '📡 <strong>Mod Luar Talian:</strong> Video YouTube memerlukan sambungan internet. Anda masih boleh menggunakan butang <strong>🔊 TTS</strong> di setiap 61 bait.';
      return;
    }
    if (singleBaitMode) {
      const tag = singleBaitMode.loop ? '🔁 Mengulang Khas' : '🎵 Memainkan Khas';
      el.innerHTML = `${tag} <strong>Bait ${singleBaitMode.no}</strong> (${fmtTime(singleBaitMode.start)} → ${fmtTime(singleBaitMode.end)}). <button type="button" class="nazam-pill" style="padding:2px 8px;margin-left:6px;" onclick="stopSingleBaitMode()">✕ Henti Kunci Bait</button>`;
      return;
    }
    if (nazamLoopA !== null && nazamLoopB !== null) {
      el.innerHTML = `🔁 <strong>Tikrār A–B AKTIF:</strong> Mengulang bahagian <strong>${fmtTime(nazamLoopA)} → ${fmtTime(nazamLoopB)}</strong> secara automatik.`;
    } else if (nazamLoopA !== null) {
      el.innerHTML = `📍 Titik mula <strong>A = ${fmtTime(nazamLoopA)}</strong> ditanda. Tekan <strong>🏁 Tandakan B</strong> apabila sampai hujung bait/bab.`;
    } else {
      const calTxt = baitCalibratedCount >= 61
        ? '✅ Masa 61 bait sudah ditentukur tepat!'
        : `⏱ Menggunakan masa anggaran (${baitCalibratedCount}/61 ditanda) — buka <strong>🎛️ Tap-Sync</strong> di atas untuk kunci masa tepat ikut rentak qari.`;
      el.innerHTML = `${calTxt}`;
    }
  }

  function startNazamAbWatcher() {
    if (nazamAbTimer) clearInterval(nazamAbTimer);
    nazamAbTimer = setInterval(() => {
      if (!ytPlayer || !ytReady) return;
      try {
        if (ytPlayer.getPlayerState && ytPlayer.getPlayerState() === 1) {
          const cur = ytPlayer.getCurrentTime();
          if (singleBaitMode) {
            if (cur >= singleBaitMode.end) {
              if (singleBaitMode.loop) {
                ytPlayer.seekTo(singleBaitMode.start, true);
              } else {
                ytPlayer.pauseVideo();
                const doneNo = singleBaitMode.no;
                singleBaitMode = null;
                updateNazamAbStatus();
                highlightActiveBaitCard(doneNo, false);
              }
            }
          } else if (nazamLoopA !== null && nazamLoopB !== null) {
            if (cur >= nazamLoopB || cur < nazamLoopA - 0.5) {
              ytPlayer.seekTo(nazamLoopA, true);
            }
          } else {
            // Auto-follow highlight current bait 1..61
            const bNo = findBaitAtTime(cur);
            if (bNo && bNo !== activeBaitNo) {
              highlightActiveBaitCard(bNo, !tapSyncOpen);
            }
          }
        }
      } catch (_) {}
    }, 100);
  }

  function buildYtPlayer() {
    if (ytPlayer || !window.YT || !window.YT.Player) return;
    const mount = document.getElementById('ytNazamPlayer');
    if (!mount) return;
    ytPlayer = new window.YT.Player('ytNazamPlayer', {
      videoId: NAZAM_VIDEO_ID,
      playerVars: {
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin
      },
      events: {
        onReady: () => {
          ytReady = true;
          startNazamAbWatcher();
          updateNazamAbStatus();
          if (pendingPlayBait) {
            const p = pendingPlayBait;
            pendingPlayBait = null;
            playBaitSong(p.no, p.loop);
          }
        },
        onStateChange: (ev) => {
          const btn = document.getElementById('btnNazamPlay');
          if (ev.data === window.YT.PlayerState.PLAYING) {
            stopSpeech();
            stopHusaryAudio();
            pauseMaqamDeck();
            if (btn) btn.textContent = '⏸ Jeda Nazam';
          } else if (ev.data === window.YT.PlayerState.ENDED) {
            if (singleBaitMode && singleBaitMode.loop) {
              ytPlayer.seekTo(singleBaitMode.start, true);
              ytPlayer.playVideo();
            } else if (nazamLoopA !== null && nazamLoopB !== null) {
              ytPlayer.seekTo(nazamLoopA, true);
              ytPlayer.playVideo();
            } else if (nazamLoopAll && !singleBaitMode) {
              ytPlayer.seekTo(0, true);
              ytPlayer.playVideo();
            } else if (btn) {
              btn.textContent = '▶ Main Semua (Auto-Ikut 1→61)';
            }
          } else {
            if (btn) btn.textContent = '▶ Main Semua (Auto-Ikut 1→61)';
          }
        }
      }
    });
  }

  function ensureNazamPlayer() {
    updateNazamAbStatus();
    if (ytPlayer) return;
    loadYouTubeApiOnce(buildYtPlayer);
  }

  window.playBaitSong = function (no, loopOne) {
    stopSpeech();
    stopHusaryAudio();
    pauseMaqamDeck();
    pauseFatihahPlayer();
    const w = getBaitWindow(no);
    singleBaitMode = { no, start: w.start, end: w.end, loop: !!loopOne };
    nazamLoopA = null;
    nazamLoopB = null;
    highlightActiveBaitCard(no, false);
    updateNazamAbStatus();
    renderTuhfahBaits();
    highlightActiveBaitCard(no, false);

    if (!ytPlayer || !ytReady) {
      pendingPlayBait = { no, loop: !!loopOne };
      ensureNazamPlayer();
      return;
    }
    ytPlayer.seekTo(w.start, true);
    ytPlayer.playVideo();
  };

  window.stopSingleBaitMode = function () {
    singleBaitMode = null;
    pauseNazamPlayer();
    updateNazamAbStatus();
    renderTuhfahBaits();
  };

  window.toggleNazamPlay = function () {
    singleBaitMode = null;
    updateNazamAbStatus();
    if (!ytPlayer || !ytReady) {
      ensureNazamPlayer();
      return;
    }
    const st = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
    if (st === 1) ytPlayer.pauseVideo();
    else ytPlayer.playVideo();
  };

  window.seekNazam = function (delta) {
    if (!ytPlayer || !ytReady) return;
    const cur = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    ytPlayer.seekTo(Math.max(0, cur + delta), true);
  };

  window.setNazamRate = function (rate) {
    document.querySelectorAll('.nazam-rate').forEach(b => {
      b.classList.toggle('active', parseFloat(b.dataset.rate) === rate);
    });
    if (ytPlayer && ytReady && ytPlayer.setPlaybackRate) {
      ytPlayer.setPlaybackRate(rate);
    }
  };

  window.toggleNazamLoopAll = function () {
    nazamLoopAll = !nazamLoopAll;
    const btn = document.getElementById('btnNazamLoopAll');
    if (btn) {
      btn.classList.toggle('active', nazamLoopAll);
      btn.textContent = nazamLoopAll ? '🔁 Ulang Penuh: HIDUP' : '➡️ Ulang Penuh: MATI';
    }
  };

  window.markNazamA = function () {
    if (!ytPlayer || !ytReady) return;
    singleBaitMode = null;
    nazamLoopA = ytPlayer.getCurrentTime();
    if (nazamLoopB !== null && nazamLoopB <= nazamLoopA) nazamLoopB = null;
    updateNazamAbStatus();
  };

  window.markNazamB = function () {
    if (!ytPlayer || !ytReady) return;
    singleBaitMode = null;
    const cur = ytPlayer.getCurrentTime();
    if (nazamLoopA === null) nazamLoopA = Math.max(0, cur - 10);
    nazamLoopB = cur <= nazamLoopA + 1 ? nazamLoopA + 8 : cur;
    ytPlayer.seekTo(nazamLoopA, true);
    ytPlayer.playVideo();
    updateNazamAbStatus();
  };

  window.clearNazamAB = function () {
    nazamLoopA = null;
    nazamLoopB = null;
    singleBaitMode = null;
    updateNazamAbStatus();
  };

  window.toggleNazamCompact = function () {
    nazamCompact = !nazamCompact;
    const st = document.getElementById('nazamStage');
    if (st) st.classList.toggle('compact', nazamCompact);
    const btn = document.getElementById('btnNazamCompact');
    if (btn) btn.textContent = nazamCompact ? '📺 Saiz Video: MINI' : '📺 Saiz Video: NORMAL';
  };

  // ===== TAP-SYNC 61-BAIT CALIBRATOR =====
  function renderTapSyncUI() {
    const prog = document.getElementById('tapSyncProgress');
    if (prog) {
      prog.textContent = baitCalibratedCount >= 61
        ? '✅ Lengkap: 61 / 61 bait ditentukur tepat!'
        : `Ditanda: ${baitCalibratedCount} / 61 bait (Seterusnya: Bait ${Math.min(61, tapSyncCursor + 1)})`;
    }
    const box = document.getElementById('tapSyncTargetBox');
    if (!box) return;
    if (tapSyncCursor >= 61) {
      box.innerHTML = `<div style="font-weight:800;color:var(--primary);">🎉 Tahniah! Kesemua 61 bait telah ditanda masanya. Klik <strong>📋 Salin JSON Masa Tepat</strong> untuk ditanam kekal!</div>`;
      return;
    }
    const b = TUHFAH.baits[tapSyncCursor];
    if (!b) return;
    box.innerHTML = `
      <div>
        <div style="font-size:0.78rem;font-weight:800;color:var(--gold);">SETERUSNYA UNTUK DITANDA → BAIT ${b.no} / 61</div>
        <div style="font-size:0.86rem;color:var(--muted);">${b.bm}</div>
      </div>
      <div dir="rtl" style="font-family:var(--ar-font);font-size:1.55rem;font-weight:700;color:var(--primary);">${b.sadr} ۞ ${b.ajuz}</div>
    `;
  }

  window.toggleTapSyncPanel = function () {
    tapSyncOpen = !tapSyncOpen;
    const p = document.getElementById('tapSyncPanel');
    if (p) p.classList.toggle('hidden', !tapSyncOpen);
    const btn = document.getElementById('btnTapSyncToggle');
    if (btn) btn.classList.toggle('active', tapSyncOpen);
    if (tapSyncOpen) {
      ensureNazamPlayer();
      renderTapSyncUI();
    }
    renderTuhfahBaits();
  };

  window.tapSyncStartFromBeginning = function () {
    singleBaitMode = null;
    tapSyncCursor = 0;
    renderTapSyncUI();
    ensureNazamPlayer();
    if (ytPlayer && ytReady) {
      ytPlayer.seekTo(0, true);
      ytPlayer.playVideo();
    }
    const msg = document.getElementById('tapSyncMsg');
    if (msg) msg.textContent = '▶ Video bermula dari 0:00 — tekan SPACE tepat bila Bait 1 bermula!';
  };

  window.tapSyncMarkNext = function () {
    if (!ytPlayer || !ytReady) {
      ensureNazamPlayer();
      return;
    }
    if (tapSyncCursor >= 61) return;
    const t = +(ytPlayer.getCurrentTime() || 0).toFixed(1);
    baitStarts[tapSyncCursor] = t;
    tapSyncCursor++;
    baitCalibratedCount = Math.max(baitCalibratedCount, tapSyncCursor);
    // Smoothly re-estimate remaining unmarked baits so end boundaries stay tidy
    if (tapSyncCursor < 61) {
      const rem = 61 - tapSyncCursor;
      const step = Math.max(4.0, (NAZAM_DURATION - t - 5.0) / rem);
      for (let i = tapSyncCursor; i < 61; i++) {
        baitStarts[i] = +(t + (i - tapSyncCursor + 1) * step).toFixed(1);
      }
    }
    saveBaitTimings();
    renderTapSyncUI();
    updateNazamAbStatus();
    renderTuhfahBaits();
    highlightActiveBaitCard(tapSyncCursor, true);
    const msg = document.getElementById('tapSyncMsg');
    if (msg) msg.textContent = `✔ Bait ${tapSyncCursor} ditanda pada ${fmtTime(t)} (${t}s)`;
  };

  window.tapSyncUndo = function () {
    if (tapSyncCursor <= 0) return;
    tapSyncCursor--;
    renderTapSyncUI();
    if (ytPlayer && ytReady) {
      const backTo = Math.max(0, (baitStarts[tapSyncCursor] || 0) - 3);
      ytPlayer.seekTo(backTo, true);
    }
    const msg = document.getElementById('tapSyncMsg');
    if (msg) msg.textContent = `↩ Diundur ke Bait ${tapSyncCursor + 1}.`;
  };

  window.pinBaitStart = function (no) {
    if (!ytPlayer || !ytReady) {
      ensureNazamPlayer();
      return;
    }
    const t = +(ytPlayer.getCurrentTime() || 0).toFixed(1);
    baitStarts[no - 1] = t;
    baitCalibratedCount = Math.max(baitCalibratedCount, no);
    saveBaitTimings();
    renderTapSyncUI();
    updateNazamAbStatus();
    renderTuhfahBaits();
    const msg = document.getElementById('tapSyncMsg');
    if (msg) msg.textContent = `📍 Bait ${no} dikunci bermula pada ${fmtTime(t)} (${t}s)!`;
  };

  window.copyTapSyncJson = function () {
    const json = JSON.stringify(baitStarts);
    const msg = document.getElementById('tapSyncMsg');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(() => {
        if (msg) msg.textContent = '📋 JSON 61 masa telah disalin ke papan keratan! Tampal di chat untuk ditanam kekal.';
      }).catch(() => {
        window.prompt('Salin JSON 61 masa di bawah:', json);
      });
    } else {
      window.prompt('Salin JSON 61 masa di bawah:', json);
    }
  };

  window.resetTapSync = function () {
    baitStarts = buildDefaultBaitStarts();
    baitCalibratedCount = 0;
    tapSyncCursor = 0;
    try { localStorage.removeItem(TIMINGS_STORAGE_KEY); } catch (_) {}
    renderTapSyncUI();
    updateNazamAbStatus();
    renderTuhfahBaits();
    const msg = document.getElementById('tapSyncMsg');
    if (msg) msg.textContent = '🔄 Masa dikembalikan kepada anggaran lalai.';
  };

  function getVoiceScore(v) {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const isOnline = /online|natural/.test(name);
    if (/hamed/.test(name) && isOnline) return 1;
    if (/zariyah|salma|shakir|bassel|hamdan|omar|layla/.test(name) && isOnline) return 2;
    if (isOnline) return 3;
    if (/maged|tarik|laila/.test(name)) return 4;
    if (/google/.test(name)) return 5;
    if (/hamed/.test(name)) return 6;
    if (/naayf|zariyah|salma|shakir/.test(name)) return 7;
    if (lang === 'ar-sa') return 8;
    return 9;
  }

  function pickArabicVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = (window.speechSynthesis.getVoices() || [])
      .filter(v => (v.lang || '').toLowerCase().startsWith('ar') || /arabic|hamed|zariyah|shakir|naayf|tariq|salma/i.test(v.name || ''))
      .sort((a, b) => getVoiceScore(a) - getVoiceScore(b));
    return vs[0] || null;
  }

  function renderVoiceSelector() {
    const slot = document.getElementById('arVoiceSlot');
    if (!slot) return;
    if (!('speechSynthesis' in window)) {
      slot.textContent = 'Pelayar tidak menyokong Web Speech TTS.';
      return;
    }
    const v = pickArabicVoice();
    slot.textContent = v ? `${v.name.replace(/Microsoft |Online \(Natural\) - /g, '')} (${v.lang})` : 'Mod Sintesis Arab (ar-SA)';
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = renderVoiceSelector;
  }

  function isBasmalahText(text) {
    const plain = String(text || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[^\u0621-\u064A\s]/g, '').trim();
    return plain === 'بسم الله الرحمن الرحيم' || plain === 'بسم الله الرحمان الرحيم';
  }

  function cleanTtsArabic(raw, isOnlineNeural = false) {
    let s = String(raw || '')
      .replace(/[\u0640\u06D6-\u06ED\u06DD﴿﴾۝«»*•\[\]()]/g, ' ')
      .replace(/\u0671/g, '\u0627')
      .replace(/إِلَ?\u0670ه/g, 'إِلَاه')
      .replace(/\u0649\u0670/g, '\u0649')
      .replace(/([\u064B-\u0650])\u0651/g, '\u0651$1')
      .replace(/\u0627\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E?\u0670\u0646([\u064E\u064F\u0650]?)/g, isOnlineNeural ? 'الرَّحْمَن$1' : 'الرَّحْمَان$1')
      .replace(/\u064E?\u0670/g, '\u064E')
      .replace(/\u0627\u064B/g, '\u064B\u0627')
      .replace(/\.{2,}|—|–/g, '، ')
      .replace(/([،؛:؟!.])([^\s])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();

    if (isBasmalahText(s)) {
      s = isOnlineNeural
        ? 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمْ.'
        : 'بِسْمِ اللَّهِ الرَّحْمَانِ الرَّحِيمْ.';
    }

    if (!isOnlineNeural) {
      s = s
        .replace(/\u0629\u064B(?=\s+[\u0621-\u064A])/g, '\u062A\u064B\u0627')
        .replace(/\u0629([\u064E\u064F\u0650\u064C\u064D])(?=\s+[\u0621-\u064A])/g, '\u062A$1');
    }
    return s;
  }

  window.stopSpeech = function () {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const st = document.getElementById('speechLiveStatus');
    if (st) st.textContent = '';
  };

  window.speakAr = function (text, rate) {
    pauseMaqamDeck();
    pauseNazamPlayer();
    if (husaryPlayer) husaryPlayer.pause();
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const v = pickArabicVoice();
    const isOnlineNeural = v && /online|natural/i.test(v.name || '');
    const cleaned = cleanTtsArabic(text, isOnlineNeural);
    const u = new SpeechSynthesisUtterance(cleaned);
    u.lang = (v && v.lang) || 'ar-SA';
    const baseRate = typeof rate === 'number' ? rate : 0.76;
    u.rate = isBasmalahText(cleaned) ? Math.min(baseRate, 0.85) : baseRate;
    if (v) u.voice = v;
    const st = document.getElementById('speechLiveStatus');
    u.onstart = () => { if (st) st.textContent = `▶ ${text.slice(0, 48)}${text.length > 48 ? '…' : ''}`; };
    u.onend = () => { if (st) st.textContent = ''; };
    u.onerror = (e) => {
      if (e && (e.error === 'canceled' || e.error === 'interrupted')) return;
      if (st) st.textContent = '';
    };
    window.speechSynthesis.speak(u);
  };

  window.stopHusaryAudio = function () {
    if (husaryPlayer) {
      husaryPlayer.pause();
      husaryPlayer.currentTime = 0;
    }
    const st = document.getElementById('husaryStatus');
    if (st) st.textContent = 'Audio dihentikan.';
  };

  window.playHusaryAyah = function (surahCode, ayahNo, arText) {
    pauseMaqamDeck();
    pauseNazamPlayer();
    stopSpeech();
    stopHusaryAudio();
    const s3 = String(surahCode).padStart(3, '0');
    const a3 = String(ayahNo).padStart(3, '0');
    const url = `https://everyayah.com/data/Husary_128kbps/${s3}${a3}.mp3`;
    husaryPlayer = new Audio(url);
    const st = document.getElementById('husaryStatus');
    if (st) st.textContent = `Memainkan al-Ḥuṣarī (${s3}:${a3}) — ${arText}`;
    husaryPlayer.play().catch(() => {
      if (st) st.textContent = 'Gagal memuatkan strim audio (semak sambungan internet).';
    });
  };

  window.loadHusarySurah = function (surahCode) {
    const s = HUSARY_SURAHS[surahCode];
    if (!s) return;
    document.getElementById('husarySurahBox').innerHTML = `
      <div style="background:var(--surface-soft);border:1.5px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
          <h3 style="margin:0;color:var(--primary);font-size:calc(1.1rem * var(--ms-scale));">${s.name}</h3>
          <span id="husaryStatus" style="font-size:0.84rem;font-weight:700;color:var(--primary-mid);">Pilih ayat untuk didengar.</span>
        </div>
        <p class="ms-text" style="margin:6px 0 0;color:var(--muted);">${s.focus}</p>
      </div>
      <div class="examples-grid">
        ${s.ayahs.map(a => `
          <div class="ex-item">
            <div>
              <div class="musyafahah-tag">🗣️ Rujuk &amp; Dengar Guru (Musyafahah)</div>
              <div class="ex-ar" lang="ar" dir="rtl">${a.ar}</div>
              ${a.ms ? `<div style="font-size:calc(0.86rem * var(--ms-scale));color:var(--text);margin:4px 0;">${a.ms}</div>` : ''}
              <div class="ex-note">${a.note}</div>
            </div>
            <div class="audio-pair">
              <button type="button" class="speak-btn" onclick="playHusaryAyah('${surahCode}', ${a.no}, '${a.ar.replace(/'/g, "\\'")}')">🎧 Main Ayat ${a.no}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  };

  // ===== PILLAR 1: TAJWID RENDERERS =====
  window.renderLessons = function (lvl) {
    const inp = document.getElementById(lvl === 'asas' ? 'searchAsas' : 'searchLanjutan');
    const q = (inp ? inp.value : '').trim().toLowerCase();
    const list = LESSONS.filter(x => x.level === lvl && (!q || (x.title + ' ' + x.desc + ' ' + x.musyafahah).toLowerCase().includes(q)));
    const cnt = document.getElementById(lvl === 'asas' ? 'countAsas' : 'countLanjutan');
    if (cnt) cnt.textContent = `Menunjukkan ${list.length} tajuk`;
    const wrap = document.getElementById(lvl === 'asas' ? 'listAsas' : 'listLanjutan');
    if (!wrap) return;

    if (list.length === 0) {
      wrap.innerHTML = `<div class="hero" style="text-align:center;">Tiada tajuk ditemui untuk carian ini.</div>`;
      return;
    }

    let items = list;
    let navHtml = '';
    if (slideMode) {
      if (slideIdx[lvl] >= list.length) slideIdx[lvl] = 0;
      const cur = slideIdx[lvl];
      items = [list[cur]];
      navHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;background:var(--surface);padding:10px 14px;border-radius:12px;border:1.5px solid var(--border);margin-bottom:14px;">
          <button type="button" class="btn" style="background:#11362a;" onclick="stepSlide('${lvl}', -1)" ${cur === 0 ? 'disabled' : ''}>← Sebelumnya</button>
          <strong>Slaid ${cur + 1} / ${list.length}</strong>
          <button type="button" class="btn" style="background:#11362a;" onclick="stepSlide('${lvl}', 1)" ${cur >= list.length - 1 ? 'disabled' : ''}>Seterusnya →</button>
        </div>
      `;
    }

    wrap.innerHTML = navHtml + items.map(item => `
      <article class="lesson-card">
        <div class="lesson-head ${lvl === 'lanjutan' ? 'adv' : ''}">
          <span class="badge">${item.num} • ${lvl === 'asas' ? 'MODUL ASAS' : 'MODUL LANJUTAN'}</span>
          <h2 style="margin:6px 0 0;font-size:calc(1.14rem * var(--ms-scale));">${item.title}</h2>
        </div>
        <div class="lesson-body">
          <img class="lesson-illus" src="${item.img}" alt="${item.title}" loading="lazy" />
          <p class="ms-text" style="margin-top:0;">${item.desc}</p>
          <div class="musyafahah-box">
            <strong>🗣️ Panduan Pra-Musyafahah Bersama Guru:</strong><br/>
            ${item.musyafahah}
          </div>
          <div class="tts-notice">
            <span>⚠️</span>
            <div><strong>Peringatan Tajwid:</strong> Audio di bawah hanyalah rujukan awal <em>imlā’ī</em> mesin. Sila sahkan bacaan tepat melalui <strong>Musyafahah bersama guru</strong>.</div>
          </div>
          <div class="examples-grid">
            ${item.examples.map(ex => `
              <div class="ex-item">
                <div>
                  <div class="musyafahah-tag">🗣️ Rujuk &amp; Dengar Guru (Musyafahah)</div>
                  <div class="ex-ar">${ex.ar}</div>
                  <div class="ex-note">${ex.note}</div>
                </div>
                <div class="audio-pair">
                  <button type="button" class="speak-btn" onclick="speakAr('${ex.speak.replace(/'/g, "\\'")}', 0.82)">🔊 Rujukan Awal</button>
                  <button type="button" class="speak-btn slow" onclick="speakAr('${ex.speak.replace(/'/g, "\\'")}', 0.58)">🐢 Perlahan</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </article>
    `).join('');
  };

  window.stepSlide = function (lvl, delta) {
    slideIdx[lvl] = Math.max(0, slideIdx[lvl] + delta);
    renderLessons(lvl);
  };

  window.selectLetter = function (idx) {
    selectedLet = idx;
    renderLetters();
    speakAr(LETTERS_29[idx].testSpeech, 0.68);
  };

  function renderLetters() {
    const grid = document.getElementById('lettersGrid');
    const detail = document.getElementById('letterDetail');
    if (!grid || !detail) return;
    grid.innerHTML = LETTERS_29.map((l, i) => `
      <button type="button" class="let-btn ${i === selectedLet ? 'active' : ''}" onclick="selectLetter(${i})">
        <span class="let-ch">${l.ch}</span>
        <span class="let-nm">${l.name}</span>
      </button>
    `).join('');

    const cur = LETTERS_29[selectedLet];
    detail.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <div class="musyafahah-tag" style="margin:0 0 6px;">🗣️ Rujuk &amp; Dengar Guru (Musyafahah)</div>
          <h3 style="margin:2px 0 6px;font-size:calc(1.25rem * var(--ms-scale));color:var(--primary);">Huruf ${cur.name} (<span class="ar-inline">${cur.ch}</span>) — Contoh: <span class="ar-inline">${cur.quran}</span></h3>
        </div>
        <div class="audio-pair">
          <button type="button" class="speak-btn" onclick="speakAr('${cur.testSpeech}', 0.68)">🔊 Uji Makhraj (${cur.test})</button>
          <button type="button" class="speak-btn slow" onclick="speakAr('${cur.harakat}', 0.66)">🎙️ 3 Baris (${cur.harakat})</button>
        </div>
      </div>
      <p class="ms-text" style="margin:8px 0;"><strong>📍 Makhraj:</strong> ${cur.makhraj}</p>
      <p class="ms-text" style="margin:8px 0;"><strong>⚖️ Sifat:</strong> ${cur.sifat}</p>
      <div class="musyafahah-box" style="margin-bottom:0;">
        <strong>👁️ Panduan Musyafahah:</strong> ${cur.musyafahah}
      </div>
    `;
  }

  const QUIZ_TYPE_LABELS = {
    single: 'MCQ Tunggal',
    multi: 'MCQ Multi Jawapan',
    match: 'Padanan A - B',
    tf: 'Betul / Salah',
    fill: 'Isi Tempat Kosong'
  };

  function defaultQuizState() {
    return {
      moduleId: (QUIZ_MODULES[0] && QUIZ_MODULES[0].id) || 'asas',
      answers: {},
      multiDraft: {},
      matchDraft: {},
      tfDraft: {},
      fillDraft: {},
      schemaOpen: false
    };
  }

  function loadQuizState() {
    const def = defaultQuizState();
    try {
      const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return {
        ...def,
        ...parsed,
        answers: parsed.answers || {},
        multiDraft: parsed.multiDraft || {},
        matchDraft: parsed.matchDraft || {},
        tfDraft: parsed.tfDraft || {},
        fillDraft: parsed.fillDraft || {}
      };
    } catch (_) {
      return def;
    }
  }

  function saveQuizState() {
    try {
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizState));
    } catch (_) {}
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getQuizItem(qi) {
    const raw = QUIZ_DATA[qi];
    return raw ? { ...raw, qi } : null;
  }

  function getModuleMeta(moduleId) {
    return QUIZ_MODULES.find(m => m.id === moduleId) || { id: moduleId, title: moduleId, short: moduleId };
  }

  function getModuleItems(moduleId) {
    return QUIZ_DATA.map((item, qi) => ({ ...item, qi })).filter(item => item.moduleId === moduleId);
  }

  function isSameIntSet(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    const sa = [...new Set(a.map(Number))].sort((x, y) => x - y);
    const sb = [...new Set(b.map(Number))].sort((x, y) => x - y);
    return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
  }

  function hashMatchShuffle(pairs, qi) {
    const indices = pairs.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = (i * 7 + qi * 13 + 3) % (i + 1);
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    if (indices.length > 1 && indices.every((v, i) => v === i)) {
      const tmp = indices[0];
      indices[0] = indices[1];
      indices[1] = tmp;
    }
    return indices;
  }

  function isQuestionAnswered(item) {
    const ans = quizState.answers[item.qi];
    return ans !== undefined && ans !== null;
  }

  function isQuestionCorrect(item) {
    const ans = quizState.answers[item.qi];
    if (ans === undefined || ans === null) return false;
    if (item.type === 'single') return ans === item.ans;
    if (item.type === 'multi') return isSameIntSet(ans, item.ans);
    if (item.type === 'match') {
      return Array.isArray(ans) && item.pairs.length === ans.length && item.pairs.every((_, i) => ans[i] === i);
    }
    if (item.type === 'tf') return ans === item.ans;
    if (item.type === 'fill') {
      return Array.isArray(ans) && item.blanks.every((b, bi) => ans[bi] === b.ans);
    }
    return false;
  }

  function getModuleStats(moduleId) {
    const items = getModuleItems(moduleId);
    let answered = 0;
    let correct = 0;
    items.forEach(item => {
      if (isQuestionAnswered(item)) answered++;
      if (isQuestionCorrect(item)) correct++;
    });
    const total = items.length;
    const pct = total ? Math.round((correct / total) * 100) : 0;
    const allDone = total > 0 && answered === total;
    return { total, answered, correct, pct, allDone, remaining: Math.max(0, total - answered) };
  }

  function getOverallStats() {
    const total = QUIZ_DATA.length;
    let answered = 0;
    let correct = 0;
    QUIZ_DATA.forEach((raw, qi) => {
      const item = { ...raw, qi };
      if (isQuestionAnswered(item)) answered++;
      if (isQuestionCorrect(item)) correct++;
    });
    const pct = total ? Math.round((correct / total) * 100) : 0;
    return { total, answered, correct, pct };
  }

  function getMultiDraft(item) {
    const cur = quizState.multiDraft[item.qi];
    if (Array.isArray(cur)) return [...cur];
    const submitted = quizState.answers[item.qi];
    return Array.isArray(submitted) ? [...submitted] : [];
  }

  function getMatchDraft(item) {
    const cur = quizState.matchDraft[item.qi];
    if (cur && Array.isArray(cur.slots) && cur.slots.length === item.pairs.length) {
      return { slots: [...cur.slots], activeChip: cur.activeChip ?? null };
    }
    const submitted = quizState.answers[item.qi];
    if (Array.isArray(submitted) && submitted.length === item.pairs.length) {
      return { slots: [...submitted], activeChip: null };
    }
    return { slots: item.pairs.map(() => null), activeChip: null };
  }

  function getFillDraft(item) {
    const cur = quizState.fillDraft[item.qi];
    if (Array.isArray(cur) && cur.length === item.blanks.length) return [...cur];
    const submitted = quizState.answers[item.qi];
    if (Array.isArray(submitted) && submitted.length === item.blanks.length) return [...submitted];
    return item.blanks.map(() => '');
  }

  function renderFillSentence(item, draft, isSubmitted) {
    let text = String((item.parts && item.parts[0]) || '');
    const tokens = text.split(/(\[\d+\])/g);
    return tokens.map(tok => {
      const m = tok.match(/^\[(\d+)\]$/);
      if (!m) return escHtml(tok);
      const bi = Number(m[1]);
      const blank = item.blanks[bi];
      if (!blank) return '';
      const selVal = draft[bi] !== '' && draft[bi] !== undefined ? Number(draft[bi]) : '';
      let cls = 'quiz-fill-select';
      if (isSubmitted) {
        cls += selVal === blank.ans ? ' is-correct' : ' is-wrong';
      }
      const optionsHtml = [`<option value="">-- Pilih --</option>`]
        .concat(blank.opts.map((opt, oi) => `<option value="${oi}" ${selVal === oi ? 'selected' : ''}>${escHtml(opt)}</option>`))
        .join('');
      return `<select class="${cls}" data-fill-q="${item.qi}" data-blank="${bi}" aria-label="Isian ${bi + 1}">${optionsHtml}</select>`;
    }).join('');
  }

  function formatSchemaAnswer(item) {
    if (item.type === 'single') {
      return `<strong>${String.fromCharCode(65 + item.ans)}. ${escHtml(item.opts[item.ans])}</strong>`;
    }
    if (item.type === 'multi') {
      return item.ans.map(i => `<strong>[${String.fromCharCode(65 + i)}] ${escHtml(item.opts[i])}</strong>`).join(', ');
    }
    if (item.type === 'match') {
      return item.pairs.map(p => `<span><strong>${escHtml(p.a)}</strong> → ${escHtml(p.b)}</span>`).join(' • ');
    }
    if (item.type === 'tf') {
      return `<strong>${item.ans ? 'BETUL' : 'SALAH'}</strong>`;
    }
    if (item.type === 'fill') {
      return item.blanks.map((b, bi) => `<span>(${bi + 1}) <strong>${escHtml(b.opts[b.ans])}</strong></span>`).join(' • ');
    }
    return '';
  }

  function renderSchemaHtml(moduleId, context) {
    const meta = getModuleMeta(moduleId);
    const items = getModuleItems(moduleId);
    const closeFn = context === 'tab' ? 'toggleQuizSchema()' : `toggleModuleSchema('${moduleId}')`;
    return `
      <div class="fq-schema-card">
        <div class="fq-schema-head">
          <strong>🔓 Skema Jawapan Rasmi — ${escHtml(meta.title)} (${items.length} Soalan)</strong>
          <button type="button" class="fq-btn" onclick="${closeFn}">Tutup Skema</button>
        </div>
        ${items.map((item, idx) => `
          <div class="fq-schema-item">
            <div><strong>${idx + 1}. [${escHtml(QUIZ_TYPE_LABELS[item.type] || item.type)}]</strong> ${escHtml(item.q)}</div>
            <div style="margin-top:4px;">Jawapan: ${formatSchemaAnswer(item)}</div>
            <div style="margin-top:3px;color:var(--muted);"><em>Huraian:</em> ${escHtml(item.exp)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderQuizCardsHtml(items) {
    return items.map((item, localIdx) => {
      const answered = isQuestionAnswered(item);
      const correct = isQuestionCorrect(item);
      const submitted = quizState.answers[item.qi];
      let bodyHtml = '';

      if (item.type === 'single') {
        bodyHtml = item.opts.map((o, oi) => {
          let cls = 'quiz-opt';
          if (answered) {
            if (oi === item.ans) cls += ' correct';
            else if (oi === submitted) cls += ' wrong';
          }
          return `<button type="button" class="${cls}" data-single-q="${item.qi}" data-opt="${oi}">${String.fromCharCode(65 + oi)}. ${escHtml(o)}</button>`;
        }).join('');
      } else if (item.type === 'multi') {
        const draft = getMultiDraft(item);
        const rowsHtml = item.opts.map((o, oi) => {
          const checked = draft.includes(oi);
          let cls = 'quiz-multi-row';
          if (answered) {
            if (item.ans.includes(oi)) cls += ' is-correct';
            else if (checked) cls += ' is-wrong';
          }
          return `
            <label class="${cls}">
              <input type="checkbox" data-multi-q="${item.qi}" data-opt="${oi}" ${checked ? 'checked' : ''} />
              <span>${String.fromCharCode(65 + oi)}. ${escHtml(o)}</span>
            </label>
          `;
        }).join('');
        bodyHtml = `
          <div class="quiz-multi-list">${rowsHtml}</div>
          <div class="quiz-actions-row">
            <button type="button" class="fq-btn primary" data-check-multi="${item.qi}">✓ Semak Pilihan</button>
          </div>
        `;
      } else if (item.type === 'match') {
        const draft = getMatchDraft(item);
        const usedSet = new Set(draft.slots.filter(v => v !== null));
        const poolOrder = hashMatchShuffle(item.pairs, item.qi);
        const rowsHtml = item.pairs.map((pair, ai) => {
          const chosenBi = draft.slots[ai];
          let slotCls = 'quiz-match-slot';
          if (answered) {
            slotCls += chosenBi === ai ? ' is-correct' : ' is-wrong';
          }
          const slotInner = chosenBi !== null
            ? `<span><strong>${escHtml(item.pairs[chosenBi].b)}</strong></span>
               <button type="button" class="fq-btn" data-match-clear="${item.qi}" data-slot="${ai}" title="Kosongkan padanan">✕</button>`
            : `<span style="color:var(--muted);">Klik atau seret jawapan B ke sini</span>`;
          const fixHint = answered && chosenBi !== ai
            ? `<div class="quiz-match-fix">✔ Padanan tepat: ${escHtml(pair.b)}</div>`
            : '';
          return `
            <div class="quiz-match-row">
              <div class="quiz-match-a">${ai + 1}. ${escHtml(pair.a)}</div>
              <div class="${slotCls}" data-match-slot="${item.qi}" data-slot="${ai}">
                ${slotInner}
                ${fixHint}
              </div>
            </div>
          `;
        }).join('');

        const chipsHtml = poolOrder.map(bi => {
          const isUsed = usedSet.has(bi);
          const isActive = draft.activeChip === bi;
          return `
            <button type="button" draggable="true" class="quiz-match-chip ${isActive ? 'active' : ''}" data-match-chip="${item.qi}" data-chip="${bi}" ${isUsed ? 'disabled style="opacity:0.45;"' : ''}>
              ${escHtml(item.pairs[bi].b)}
            </button>
          `;
        }).join('');

        bodyHtml = `
          <div class="quiz-match-board">
            ${rowsHtml}
            <div class="quiz-match-pool" aria-label="Pilihan B">${chipsHtml}</div>
          </div>
          <div class="quiz-actions-row">
            <button type="button" class="fq-btn primary" data-check-match="${item.qi}">✓ Semak Padanan</button>
            <button type="button" class="fq-btn" data-reset-match="${item.qi}">↺ Kosongkan</button>
          </div>
        `;
      } else if (item.type === 'tf') {
        const bCls = answered ? (item.ans === true ? 'quiz-tf-btn is-correct' : (submitted === true ? 'quiz-tf-btn is-wrong' : 'quiz-tf-btn')) : 'quiz-tf-btn';
        const sCls = answered ? (item.ans === false ? 'quiz-tf-btn is-correct' : (submitted === false ? 'quiz-tf-btn is-wrong' : 'quiz-tf-btn')) : 'quiz-tf-btn';
        bodyHtml = `
          <div class="quiz-tf-group">
            <button type="button" class="${bCls}" data-tf-q="${item.qi}" data-val="true">✓ BETUL</button>
            <button type="button" class="${sCls}" data-tf-q="${item.qi}" data-val="false">✕ SALAH</button>
          </div>
        `;
      } else if (item.type === 'fill') {
        const draft = getFillDraft(item);
        bodyHtml = `
          <div class="quiz-fill-box">${renderFillSentence(item, draft, answered)}</div>
          <div class="quiz-actions-row">
            <button type="button" class="fq-btn primary" data-check-fill="${item.qi}">✓ Semak Isian</button>
          </div>
        `;
      }

      const expHtml = answered ? `
        <div class="quiz-exp ${correct ? 'ok' : 'err'}">
          <strong>${correct ? '✔ Tepat!' : '✘ Kurang tepat.'}</strong> ${escHtml(item.exp)}
        </div>
      ` : '';

      return `
        <article class="quiz-card" data-quiz-card="${item.qi}">
          <div class="quiz-card-top">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              <span class="quiz-qnum">Soalan ${localIdx + 1}</span>
              <span class="quiz-type-badge">${escHtml(QUIZ_TYPE_LABELS[item.type] || item.type)}</span>
            </div>
            <span class="quiz-topic-tag">${escHtml(item.topic || '')}</span>
          </div>
          <div class="quiz-qtext">${escHtml(item.q)}</div>
          ${bodyHtml}
          ${expHtml}
        </article>
      `;
    }).join('');
  }

  function bindQuizInteractiveEvents(rootEl) {
    if (!rootEl || rootEl.dataset.quizBound === '1') return;
    rootEl.dataset.quizBound = '1';

    rootEl.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      const singleBtn = target.closest('[data-single-q]');
      if (singleBtn) {
        const qi = Number(singleBtn.dataset.singleQ);
        quizState.answers[qi] = Number(singleBtn.dataset.opt);
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const multiBtn = target.closest('[data-check-multi]');
      if (multiBtn) {
        const qi = Number(multiBtn.dataset.checkMulti);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getMultiDraft(item);
        if (draft.length === 0) {
          showToast('Sila tandakan sekurang-kurangnya satu jawapan sebelum menyemak.');
          return;
        }
        quizState.answers[qi] = [...draft].sort((a, b) => a - b);
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const chipBtn = target.closest('[data-match-chip]');
      if (chipBtn) {
        const qi = Number(chipBtn.dataset.matchChip);
        const chipIdx = Number(chipBtn.dataset.chip);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getMatchDraft(item);
        draft.activeChip = draft.activeChip === chipIdx ? null : chipIdx;
        quizState.matchDraft[qi] = draft;
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const clearBtn = target.closest('[data-match-clear]');
      if (clearBtn) {
        const qi = Number(clearBtn.dataset.matchClear);
        const slotIdx = Number(clearBtn.dataset.slot);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getMatchDraft(item);
        draft.slots[slotIdx] = null;
        quizState.matchDraft[qi] = draft;
        delete quizState.answers[qi];
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const slotBox = target.closest('[data-match-slot]');
      if (slotBox) {
        const qi = Number(slotBox.dataset.matchSlot);
        const slotIdx = Number(slotBox.dataset.slot);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getMatchDraft(item);
        if (draft.activeChip !== null) {
          draft.slots = draft.slots.map(v => (v === draft.activeChip ? null : v));
          draft.slots[slotIdx] = draft.activeChip;
          draft.activeChip = null;
          quizState.matchDraft[qi] = draft;
          delete quizState.answers[qi];
          saveQuizState();
          renderAllQuizViews();
        }
        return;
      }

      const checkMatchBtn = target.closest('[data-check-match]');
      if (checkMatchBtn) {
        const qi = Number(checkMatchBtn.dataset.checkMatch);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getMatchDraft(item);
        if (draft.slots.some(v => v === null)) {
          showToast('Sila lengkapkan semua padanan A → B terlebih dahulu.');
          return;
        }
        quizState.answers[qi] = [...draft.slots];
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const resetMatchBtn = target.closest('[data-reset-match]');
      if (resetMatchBtn) {
        const qi = Number(resetMatchBtn.dataset.resetMatch);
        const item = getQuizItem(qi);
        if (!item) return;
        quizState.matchDraft[qi] = { slots: item.pairs.map(() => null), activeChip: null };
        delete quizState.answers[qi];
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const tfBtn = target.closest('[data-tf-q]');
      if (tfBtn) {
        const qi = Number(tfBtn.dataset.tfQ);
        quizState.answers[qi] = tfBtn.dataset.val === 'true';
        saveQuizState();
        renderAllQuizViews();
        return;
      }

      const fillBtn = target.closest('[data-check-fill]');
      if (fillBtn) {
        const qi = Number(fillBtn.dataset.checkFill);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getFillDraft(item);
        if (draft.some(v => v === '' || v === null || v === undefined)) {
          showToast('Sila pilih semua tempat kosong sebelum menyemak.');
          return;
        }
        quizState.answers[qi] = draft.map(Number);
        saveQuizState();
        renderAllQuizViews();
      }
    });

    rootEl.addEventListener('change', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      const multiChk = target.closest('[data-multi-q]');
      if (multiChk && multiChk instanceof HTMLInputElement) {
        const qi = Number(multiChk.dataset.multiQ);
        const opt = Number(multiChk.dataset.opt);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = new Set(getMultiDraft(item));
        if (multiChk.checked) draft.add(opt);
        else draft.delete(opt);
        quizState.multiDraft[qi] = [...draft];
        delete quizState.answers[qi];
        saveQuizState();
        return;
      }

      const fillSel = target.closest('[data-fill-q]');
      if (fillSel && fillSel instanceof HTMLSelectElement) {
        const qi = Number(fillSel.dataset.fillQ);
        const bi = Number(fillSel.dataset.blank);
        const item = getQuizItem(qi);
        if (!item) return;
        const draft = getFillDraft(item);
        draft[bi] = fillSel.value === '' ? '' : Number(fillSel.value);
        quizState.fillDraft[qi] = draft;
        delete quizState.answers[qi];
        saveQuizState();
      }
    });

    rootEl.addEventListener('dragstart', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const chip = target ? target.closest('[data-match-chip]') : null;
      if (!chip) return;
      quizDragItem = { qi: Number(chip.dataset.matchChip), chip: Number(chip.dataset.chip) };
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(chip.dataset.chip));
      }
    });

    rootEl.addEventListener('dragover', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target && target.closest('[data-match-slot]')) e.preventDefault();
    });

    rootEl.addEventListener('drop', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const slot = target ? target.closest('[data-match-slot]') : null;
      if (!slot || !quizDragItem) return;
      e.preventDefault();
      const qi = Number(slot.dataset.matchSlot);
      if (quizDragItem.qi !== qi) return;
      const slotIdx = Number(slot.dataset.slot);
      const item = getQuizItem(qi);
      if (!item) return;
      const draft = getMatchDraft(item);
      draft.slots = draft.slots.map(v => (v === quizDragItem.chip ? null : v));
      draft.slots[slotIdx] = quizDragItem.chip;
      draft.activeChip = null;
      quizState.matchDraft[qi] = draft;
      delete quizState.answers[qi];
      quizDragItem = null;
      saveQuizState();
      renderAllQuizViews();
    });
  }

  window.openQuizLockModal = function (moduleId) {
    const meta = getModuleMeta(moduleId);
    const st = getModuleStats(moduleId);
    const pctDone = st.total ? Math.round((st.answered / st.total) * 100) : 0;
    const msgEl = document.getElementById('quizLockMsg');
    const barEl = document.getElementById('quizLockBar');
    if (msgEl) {
      msgEl.innerHTML = `Skema Jawapan untuk <strong>${escHtml(meta.title)}</strong> dikunci dahulu sehingga kesemua <strong>${st.total} soalan</strong> dijawab. Anda telah menjawab <strong>${st.answered} / ${st.total}</strong> (${st.remaining} soalan lagi berbaki).`;
    }
    if (barEl) barEl.style.width = `${pctDone}%`;
    const modal = document.getElementById('quizLockModal');
    if (modal) modal.classList.remove('hidden');
  };

  window.closeQuizLockModal = function () {
    const modal = document.getElementById('quizLockModal');
    if (modal) modal.classList.add('hidden');
  };

  window.selectQuizModule = function (moduleId) {
    quizState.moduleId = moduleId;
    quizState.schemaOpen = false;
    saveQuizState();
    renderAllQuizViews();
  };

  window.openQuizModule = function (moduleId) {
    quizState.moduleId = moduleId;
    quizState.schemaOpen = false;
    saveQuizState();
    switchPillar('tajwid', false);
    switchTajwidTab('kuiz', false);
    renderAllQuizViews();
    scrollToSectionElement(document.getElementById('sec-kuiz'));
  };

  window.toggleQuizSchema = function () {
    const st = getModuleStats(quizState.moduleId);
    if (!st.allDone) {
      openQuizLockModal(quizState.moduleId);
      return;
    }
    quizState.schemaOpen = !quizState.schemaOpen;
    saveQuizState();
    renderAllQuizViews();
  };

  window.toggleModuleSchema = function (moduleId) {
    const st = getModuleStats(moduleId);
    if (!st.allDone) {
      openQuizLockModal(moduleId);
      return;
    }
    moduleSchemaOpen[moduleId] = !moduleSchemaOpen[moduleId];
    renderAllQuizViews();
  };

  window.resetTajwidQuiz = function (moduleId) {
    const targetMod = moduleId || quizState.moduleId;
    getModuleItems(targetMod).forEach(item => {
      delete quizState.answers[item.qi];
      delete quizState.multiDraft[item.qi];
      delete quizState.matchDraft[item.qi];
      delete quizState.tfDraft[item.qi];
      delete quizState.fillDraft[item.qi];
    });
    if (targetMod === quizState.moduleId) quizState.schemaOpen = false;
    moduleSchemaOpen[targetMod] = false;
    saveQuizState();
    renderAllQuizViews();
  };

  function renderQuizDashboard() {
    const dash = document.getElementById('quizDashboard');
    if (!dash) return;
    dash.innerHTML = QUIZ_MODULES.map(mod => {
      const st = getModuleStats(mod.id);
      const isAct = mod.id === quizState.moduleId;
      const barW = st.total ? Math.round((st.answered / st.total) * 100) : 0;
      return `
        <button type="button" class="fq-dash-card ${isAct ? 'active' : ''}" onclick="selectQuizModule('${mod.id}')">
          <div class="fq-dash-top">
            <span class="fq-dash-title">${escHtml(mod.short)}</span>
            <span class="fq-dash-pct">${st.correct}/${st.total} (${st.pct}%)</span>
          </div>
          <div class="fq-dash-sub">Dijawab: ${st.answered} / ${st.total} • ${st.allDone ? '🔓 Skema Terbuka' : '🔒 Skema Dikunci'}</div>
          <div class="fq-bar-wrap"><div class="fq-bar-fill" style="width:${barW}%"></div></div>
        </button>
      `;
    }).join('');
  }

  function renderModuleEndQuiz(moduleId, mountId) {
    const mount = document.getElementById(mountId);
    if (!mount) return;
    const meta = getModuleMeta(moduleId);
    const items = getModuleItems(moduleId);
    const st = getModuleStats(moduleId);
    const schemaVisible = Boolean(st.allDone && moduleSchemaOpen[moduleId]);
    const schemaBtnLabel = st.allDone ? (schemaVisible ? 'Tutup Skema Jawapan' : '🔓 Buka Skema Jawapan') : '🔒 Skema Jawapan';

    mount.innerHTML = `
      <div class="module-end-quiz-box" data-module-quiz="${moduleId}">
        <div class="module-end-head">
          <div>
            <h3 class="module-end-title">📝 Kuiz Pengukuhan Tamat Modul: ${escHtml(meta.title)}</h3>
            <p class="module-end-sub">5 Jenis Soalan Seimbang (MCQ Tunggal, MCQ Multi, Padanan A–B, Betul/Salah &amp; Isi Tempat Kosong)</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span class="fq-meta-pill">${st.correct} / ${st.total} (${st.pct}%)</span>
            <button type="button" class="fq-btn" onclick="toggleModuleSchema('${moduleId}')">${schemaBtnLabel}</button>
            <button type="button" class="fq-btn" onclick="resetTajwidQuiz('${moduleId}')">🔄 Ulang Modul</button>
            <button type="button" class="fq-btn primary" onclick="openQuizModule('${moduleId}')">📊 Papan Pemuka Kuiz</button>
          </div>
        </div>
        ${schemaVisible ? renderSchemaHtml(moduleId, 'module') : ''}
        ${renderQuizCardsHtml(items)}
      </div>
    `;
    bindQuizInteractiveEvents(mount);
  }

  function renderQuiz() {
    const container = document.getElementById('quizContainer');
    if (!container) return;
    const ov = getOverallStats();
    const scoreEl = document.getElementById('qScore');
    if (scoreEl) scoreEl.textContent = `Keseluruhan: ${ov.correct} / ${ov.total} (${ov.pct}%)`;

    renderQuizDashboard();

    const activeMod = quizState.moduleId;
    const meta = getModuleMeta(activeMod);
    const items = getModuleItems(activeMod);
    const st = getModuleStats(activeMod);

    const schemaBtn = document.getElementById('btnQuizSchemaToggle');
    if (schemaBtn) {
      if (st.allDone) {
        schemaBtn.textContent = quizState.schemaOpen ? 'Tutup Skema Jawapan' : '🔓 Skema Jawapan (Terbuka)';
      } else {
        schemaBtn.textContent = '🔒 Skema Jawapan';
      }
    }

    const activeMetaEl = document.getElementById('quizActiveMeta');
    if (activeMetaEl) {
      activeMetaEl.innerHTML = `
        <div class="fq-meta-left">
          <strong style="color:var(--primary);">${escHtml(meta.title)}</strong>
          <span class="fq-meta-pill">Skor Modul: ${st.correct} / ${st.total} (${st.pct}%)</span>
          <span style="font-size:0.84rem;font-weight:700;color:var(--muted);">Kemajuan: ${st.answered} / ${st.total} dijawab</span>
        </div>
        <div class="fq-meta-actions">
          <button type="button" class="fq-btn" onclick="toggleQuizSchema()">${st.allDone ? (quizState.schemaOpen ? 'Tutup Skema' : '🔓 Buka Skema') : '🔒 Skema Dikunci'}</button>
          <button type="button" class="fq-btn" onclick="resetTajwidQuiz('${activeMod}')">🔄 Reset Modul</button>
        </div>
      `;
    }

    const schemaBox = document.getElementById('quizSchemaBox');
    if (schemaBox) {
      if (st.allDone && quizState.schemaOpen) {
        schemaBox.innerHTML = renderSchemaHtml(activeMod, 'tab');
        schemaBox.classList.remove('hidden');
      } else {
        schemaBox.innerHTML = '';
        schemaBox.classList.add('hidden');
      }
    }

    container.innerHTML = renderQuizCardsHtml(items);
    bindQuizInteractiveEvents(container);
  }

  function renderAllQuizViews() {
    const keepY = window.scrollY;
    renderQuiz();
    renderModuleEndQuiz('asas', 'moduleEndQuizAsas');
    renderModuleEndQuiz('lanjutan', 'moduleEndQuizLanjutan');
    renderModuleEndQuiz('tuhfah', 'moduleEndQuizTuhfah');
    renderModuleEndQuiz('maqam', 'moduleEndQuizMaqam');
    requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - keepY) > 2) {
        window.scrollTo({ top: keepY, behavior: 'instant' });
      }
    });
  }

  // ===== PILLAR 2: TUHFATUL ATFAL RENDERERS =====
  function stripTasykil(s) {
    return s.replace(/[\u064B-\u065F\u0670]/g, '');
  }

  function highlightFirstChar(words) {
    return words.map(w => {
      const m = w.match(/^([\u0621-\u064A][\u064B-\u065F\u0670]*)(.*)$/);
      if (!m) return `<span class="m-word">${w}</span>`;
      return `<span class="m-word"><span class="first">${m[1]}</span>${m[2]}</span>`;
    }).join('');
  }

  window.jumpToTuhfahSection = function (secId) {
    switchPillar('tuhfah', false);
    switchTuhfahTab('matan', false);
    const sel = document.getElementById('baitSectionFilter');
    if (sel) sel.value = secId;
    const inp = document.getElementById('baitSearch');
    if (inp) inp.value = '';
    renderTuhfahBaits();
    scrollToSectionElement(document.getElementById('tuhfah-tab-matan'));
  };

  function initTuhfahInfographics() {
    const ikhfaWords = ['صِفْ','ذَا','ثَنَا','كَمْ','جَادَ','شَخْصٌ','قَدْ','سَمَا','دُمْ','طَيِّبًا','زِدْ','فِي','تُقًى','ضَعْ','ظَالِمَا'];
    const syamsiWords = ['طِبْ','ثُمَّ','صِلْ','رُحْمًا','تَفُزْ','ضِفْ','ذَا','نِعَمْ','دَعْ','سُوءَ','ظَنٍّ','زُرْ','شَرِيفًا','لِلْكَرَمْ'];

    const ikhfaEl = document.getElementById('ikhfaMnemonic');
    if (ikhfaEl) ikhfaEl.innerHTML = highlightFirstChar(ikhfaWords);

    const syamsiEl = document.getElementById('syamsiMnemonic');
    if (syamsiEl) syamsiEl.innerHTML = highlightFirstChar(syamsiWords);

    const rm = document.getElementById('roadmapGrid');
    const sel = document.getElementById('baitSectionFilter');
    if (rm) {
      rm.innerHTML = TUHFAH.sections.map(s => `
        <div class="rm-node" onclick="jumpToTuhfahSection('${s.id}')">
          <div class="rm-num">Bab ${s.num} • ${s.badge}</div>
          <div class="rm-ar">${s.ar}</div>
          <div class="rm-bm">${s.bm}</div>
          <div class="rm-rng">${s.range}</div>
        </div>
      `).join('');
    }
    if (sel) {
      sel.innerHTML = `<option value="all">Semua 10 Bab (61 Bait)</option>` +
        TUHFAH.sections.map(s => `<option value="${s.id}">${s.num}. ${s.bm} (${s.range})</option>`).join('');
    }
  }

  window.renderTuhfahBaits = function () {
    const mount = document.getElementById('baitsMount');
    if (!mount) return;
    const q = (document.getElementById('baitSearch')?.value || '').trim().toLowerCase();
    const sec = document.getElementById('baitSectionFilter')?.value || 'all';
    const secMap = Object.fromEntries(TUHFAH.sections.map(s => [s.id, s]));

    const filtered = TUHFAH.baits.filter(b => {
      if (sec !== 'all' && b.section !== sec) return false;
      if (!q) return true;
      const hay = `${b.no} ${b.sadr} ${b.ajuz} ${stripTasykil(b.sadr)} ${stripTasykil(b.ajuz)} ${b.bm} ${secMap[b.section].bm}`.toLowerCase();
      return hay.includes(q);
    });

    const meta = document.getElementById('baitCountMeta');
    if (meta) meta.textContent = `${filtered.length} / ${TUHFAH.baits.length} bait`;

    let html = '';
    let lastSec = null;
    for (const b of filtered) {
      if (b.section !== lastSec) {
        const s = secMap[b.section];
        html += `
          <div class="sec-divider">
            <div>
              <strong>Bab ${s.num}: ${s.bm}</strong>
              <div style="font-size:0.8rem;opacity:0.88;">${s.range} • ${s.summary}</div>
            </div>
            <span class="ar" dir="rtl">${s.ar}</span>
          </div>`;
        lastSec = b.section;
      }
      const sadr = showTasykil ? b.sadr : stripTasykil(b.sadr);
      const ajuz = showTasykil ? b.ajuz : stripTasykil(b.ajuz);
      const speakTxt = `${b.sadr}، ${b.ajuz}`.replace(/'/g, "\\'");
      const win = getBaitWindow(b.no);
      const isPlaying = activeBaitNo === b.no;
      const isLoopingThis = singleBaitMode && singleBaitMode.no === b.no && singleBaitMode.loop;
      html += `
        <article id="bait-card-${b.no}" class="bait-card ${isPlaying ? 'playing-bait' : ''}">
          <div class="bait-head">
            <div class="bait-head-left">
              <span class="bait-no">Bait ${b.no}</span>
              <span class="bait-time-tag">⏱ ${fmtTime(win.start)} – ${fmtTime(win.end)}</span>
            </div>
            <div class="bait-actions">
              <button type="button" class="speak-mini song" onclick="playBaitSong(${b.no}, false)">🎵 Lagu Bait ${b.no}</button>
              <button type="button" class="speak-mini ${isLoopingThis ? 'loop-on' : ''}" onclick="playBaitSong(${b.no}, true)" title="Ulang khas Bait ${b.no}">🔁 Ulang</button>
              <button type="button" class="speak-mini" onclick="speakAr('${speakTxt}', 0.78)" title="Audio luar talian (TTS Arab)">🔊 TTS</button>
              ${tapSyncOpen ? `<button type="button" class="speak-mini loop-on" onclick="pinBaitStart(${b.no})" title="Kunci masa mula Bait ${b.no} pada detik video semasa">📍 Mula Sini</button>` : ''}
            </div>
          </div>
          <div class="bait-ar-line">
            <div class="bait-sadr">${sadr}</div>
            <div class="bait-sep">۞</div>
            <div class="bait-ajuz">${ajuz}</div>
          </div>
          <div class="bait-bm">${b.bm}</div>
        </article>`;
    }

    mount.innerHTML = html || '<div class="bait-card" style="text-align:center;">Tiada bait sepadan dengan carian anda.</div>';
  };

  // ===== PILLAR 3: STUDIO 7 MAQAM RENDERERS & SYNTH =====
  function getAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  window.playBellMidi = function (midi, delaySec, durSec) {
    const ctx = getAudioCtx();
    const delay = typeof delaySec === 'number' ? delaySec : 0;
    const dur = typeof durSec === 'number' ? durSec : 0.75;
    const now = ctx.currentTime + delay;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    g2.gain.setValueAtTime(0.18, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.6);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  };

  window.selectTrack = function (idx, autoPlay) {
    stopSpeech();
    stopHusaryAudio();
    pauseNazamPlayer();
    pauseFatihahPlayer();
    currentMaqamIdx = (idx + MAQAMS.length) % MAQAMS.length;
    const m = MAQAMS[currentMaqamIdx];
    const aud = document.getElementById('mainAudio');
    document.getElementById('nowPlayingTitle').textContent = `${m.num}. ${m.name} (${m.arab}) — Nada Asas ${m.tonic}`;
    document.getElementById('nowPlayingSub').textContent = m.karakter;
    const stEl = document.getElementById('maqamAudioStatus');
    aud.src = m.file;
    aud.load();
    if (autoPlay !== false) {
      if (stEl) stEl.textContent = `⏳ Memuatkan ${m.name}...`;
      const p = aud.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (stEl) stEl.textContent = `🔊 Memainkan ${m.name}`;
        }).catch(err => {
          if (stEl) stEl.textContent = `⚠️ Tekan butang ▶ pada pemain audio di bawah (${err && err.name ? err.name : 'Sila klik Main'}).`;
        });
      }
    }
    renderMaqamGrid();
  };

  window.stepTrack = function (delta) {
    selectTrack(currentMaqamIdx + delta, true);
  };

  window.toggleLoop = function () {
    const aud = document.getElementById('mainAudio');
    const btn = document.getElementById('btnLoop');
    aud.loop = !aud.loop;
    if (btn) {
      btn.classList.toggle('active', aud.loop);
      btn.textContent = aud.loop ? '🔁 Ulang Trek: HIDUP' : '➡️ Ulang Trek: MATI';
    }
  };

  window.setVol = function (v) {
    const aud = document.getElementById('mainAudio');
    aud.volume = parseFloat(v);
    const lbl = document.getElementById('volLbl');
    if (lbl) lbl.textContent = Math.round(v * 100) + '%';
  };

  function renderMaqamGrid() {
    const grid = document.getElementById('maqamGrid');
    if (!grid) return;
    grid.innerHTML = MAQAMS.map((m, idx) => {
      const fIdx = FATIHAH_MAQAM_META.findIndex(x => x.studioIdx === idx);
      const fw = fIdx >= 0 ? getFatihahWindow(fIdx) : null;
      const isFatihahNow = fatihahInlineOpen && fatihahSingleSlice && fatihahSingleSlice.idx === fIdx;
      return `
      <div class="m-card ${idx === currentMaqamIdx || isFatihahNow ? 'playing' : ''}">
        <div>
          <div class="m-top">
            <div>
              <span class="m-num">MAQAM ${m.num} • ASAS ${m.tonic}</span>
              <h3 class="m-title">${m.name}</h3>
            </div>
            <div class="m-arab">${m.arab}</div>
          </div>
          <div class="m-meta"><strong>Suasana:</strong> ${m.karakter}</div>
          <div class="m-meta"><strong>Qurra’ Masyhur:</strong> ${m.qurra}</div>
          <div class="m-meta"><strong>Contoh Surah:</strong> ${m.surah}</div>
          <div class="m-ear"><strong>👂 Kunci Telinga:</strong> ${m.ear}</div>
        </div>
        <div class="m-actions">
          <button type="button" class="play-btn" onclick="selectTrack(${idx}, true)">
            ${idx === currentMaqamIdx ? '🔊 Revisi MP3' : '▶ Revisi MP3'}
          </button>
          <button type="button" class="piano-btn ${isFatihahNow ? 'active' : ''}" onclick="playFatihahInlineByStudioIdx(${idx})" title="Mainkan potongan bacaan Al-Fātiḥah dalam ${m.name} sahaja (${fw ? fmtTime(fw.start) + '–' + fmtTime(fw.end) : ''})">
            📖 Al-Fātiḥah ${fw ? '(' + fmtTime(fw.start) + ')' : ''}
          </button>
          <button type="button" class="piano-btn" onclick="jumpToScale(${idx})" title="Uji tangga nada & suku nada maqam ini">🎹 Tangga Nada</button>
          ${fatihahSyncOpen && fIdx >= 0 ? `<button type="button" class="speak-mini loop-on" onclick="pinFatihahStart(${fIdx})">📍 Mula Sini</button>` : ''}
        </div>
      </div>
    `;
    }).join('');
  }

  window.jumpToScale = function (idx) {
    selectedScaleIdx = idx;
    switchMaqamTab('scale');
    renderScalePanel();
    playScaleSweep();
  };

  window.selectScaleMaqam = function (i) {
    selectedScaleIdx = i;
    renderScalePanel();
    playScaleSweep();
  };

  function renderScalePanel() {
    const m = MAQAMS[selectedScaleIdx];
    const sel = document.getElementById('scaleSelector');
    if (sel) {
      sel.innerHTML = MAQAMS.map((item, i) => `
        <button type="button" class="tab-btn ${i === selectedScaleIdx ? 'active' : ''}" onclick="selectScaleMaqam(${i})">
          ${item.num}. ${item.name}
        </button>
      `).join('');
    }
    const info = document.getElementById('scaleInfoText');
    if (info) info.textContent = `${m.name} (${m.arab}) • Nada Asas: ${m.tonic}`;
    const keys = document.getElementById('scaleKeys');
    if (keys) {
      keys.innerHTML = m.scale.map((k, kIdx) => `
        <button type="button" id="skey-${kIdx}" class="key-btn ${k.q ? 'quarter' : ''}" onclick="playBellMidi(${k.midi}, 0, 0.9)">
          <div style="font-size:1.05rem;font-weight:700;color:var(--primary);">${k.note}</div>
          <div style="font-size:0.76rem;color:var(--muted);margin-top:4px;">${k.label}</div>
        </button>
      `).join('');
    }
  }

  window.playScaleSweep = function () {
    pauseMaqamDeck();
    const m = MAQAMS[selectedScaleIdx];
    const up = m.scale.map((k, i) => ({ midi: k.midi, idx: i }));
    const down = up.slice(0, -1).reverse();
    const seq = up.concat(down);
    seq.forEach((step, pos) => {
      const t = pos * 0.34;
      playBellMidi(step.midi, t, 0.55);
      setTimeout(() => {
        const el = document.getElementById('skey-' + step.idx);
        if (el) {
          el.classList.add('lit');
          setTimeout(() => el.classList.remove('lit'), 260);
        }
      }, t * 1000);
    });
  };

  window.newEarQuiz = function (autoPlay) {
    quizAnswered = false;
    quizTargetIdx = Math.floor(Math.random() * MAQAMS.length);
    const fb = document.getElementById('earQuizFeedback');
    if (fb) fb.textContent = '';
    const opts = document.getElementById('earQuizOptions');
    if (opts) {
      opts.innerHTML = MAQAMS.map((m, idx) => `
        <button type="button" class="quiz-opt" id="mqopt-${idx}" onclick="checkEarQuiz(${idx})">
          ${m.num}. ${m.name} (${m.arab}) — <span style="font-weight:400;font-size:0.86rem;">${m.karakter}</span>
        </button>
      `).join('');
    }
    if (autoPlay) replayEarQuiz();
  };

  window.replayEarQuiz = function () {
    pauseMaqamDeck();
    const m = MAQAMS[quizTargetIdx];
    m.phrase.forEach((midi, i) => {
      playBellMidi(midi, i * 0.38, 0.62);
    });
  };

  window.checkEarQuiz = function (chosenIdx) {
    if (quizAnswered) return;
    quizAnswered = true;
    quizTotal++;
    const target = MAQAMS[quizTargetIdx];
    const chosenBtn = document.getElementById('mqopt-' + chosenIdx);
    const rightBtn = document.getElementById('mqopt-' + quizTargetIdx);
    const fb = document.getElementById('earQuizFeedback');
    if (chosenIdx === quizTargetIdx) {
      quizCorrect++;
      if (chosenBtn) chosenBtn.classList.add('correct');
      if (fb) fb.innerHTML = `✅ Tepat sekali! Itu ialah <strong>${target.name}</strong>. (${target.ear})`;
    } else {
      if (chosenBtn) chosenBtn.classList.add('wrong');
      if (rightBtn) rightBtn.classList.add('correct');
      if (fb) fb.innerHTML = `❌ Jawapan tepat ialah <strong>${target.name}</strong>. Petunjuk: ${target.ear}`;
    }
    const sc = document.getElementById('earQuizScore');
    if (sc) sc.textContent = `${quizCorrect} / ${quizTotal}`;
  };

  function renderMaqamMatrix() {
    const tbody = document.getElementById('matrixBody');
    if (!tbody) return;
    tbody.innerHTML = MAQAMS.map(m => `
      <tr>
        <td><strong>${m.num}</strong></td>
        <td><strong>${m.name}</strong><br><span style="color:var(--gold);font-weight:700;font-family:var(--ar-font);font-size:1.25rem;">${m.arab}</span></td>
        <td>${m.tonic}</td>
        <td>${m.ear}</td>
        <td>${m.surah}</td>
        <td>${m.qurra}</td>
      </tr>
    `).join('');
  }

  // ===== AL-FATIHAH 7 MAQAM VIDEO PLAYER (USTADZ FAHMI ASRAF) =====
  function loadFatihahTimings() {
    if (Array.isArray(window.FATIHAH_7MAQAM_STARTS) && window.FATIHAH_7MAQAM_STARTS.length === 7) {
      fatihahStarts = window.FATIHAH_7MAQAM_STARTS.slice();
    } else {
      fatihahStarts = FATIHAH_MAQAM_META.map(x => x.defaultStart);
    }
    try {
      const raw = localStorage.getItem(FATIHAH_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length === 7) fatihahStarts = arr;
      }
    } catch (_) {}
  }

  function saveFatihahTimings() {
    try { localStorage.setItem(FATIHAH_STORAGE_KEY, JSON.stringify(fatihahStarts)); } catch (_) {}
  }

  function getFatihahWindow(idx) {
    const i = Math.max(0, Math.min(6, idx));
    const start = fatihahStarts[i] ?? 0;
    const end = i < 6 ? Math.max(start + 5, (fatihahStarts[i + 1] ?? FATIHAH_DURATION) - 0.5) : FATIHAH_DURATION;
    return { start, end };
  }

  function findFatihahIdxAtTime(sec) {
    let found = 0;
    for (let i = 0; i < fatihahStarts.length; i++) {
      if (sec >= fatihahStarts[i] - 0.3) found = i;
      else break;
    }
    return found;
  }

  function renderFatihahMaqamGrid() {
    const grid = document.getElementById('fatihahMaqamGrid');
    if (!grid) return;
    grid.innerHTML = FATIHAH_MAQAM_META.map((m, idx) => {
      const w = getFatihahWindow(idx);
      const isAct = idx === fatihahActiveIdx;
      return `
        <div class="fm-card ${isAct ? 'active' : ''}">
          <div class="fm-head">
            <span class="fm-name">${m.order}. ${m.name}</span>
            <span class="fm-ar">${m.arab}</span>
          </div>
          <div class="fm-time">⏱ ${fmtTime(w.start)} – ${fmtTime(w.end)}</div>
          <div class="fm-btns">
            <button type="button" class="speak-mini song" style="flex:1;" onclick="playFatihahMaqam(${idx})">▶ Dengar ${m.name}</button>
            ${fatihahSyncOpen ? `<button type="button" class="speak-mini loop-on" onclick="pinFatihahStart(${idx})">📍 Mula Sini</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderFatihahAyahList() {
    const box = document.getElementById('fatihahAyahList');
    if (!box) return;
    const s = HUSARY_SURAHS['001'];
    if (!s || !s.ayahs) return;
    const arDigits = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
    const toArNum = n => String(n).split('').map(d => arDigits[+d] || d).join('');
    box.innerHTML = s.ayahs.map(a => `
      <div class="fatihah-ayah-row">
        <div class="fatihah-ayah-left">
          <span class="fatihah-ayah-num">${a.no}</span>
          <div class="fatihah-ayah-ms">${a.ms || ''}</div>
        </div>
        <div class="fatihah-ayah-ar" lang="ar" dir="rtl">${a.ar} <span class="fatihah-ayah-end">﴿${toArNum(a.no)}﴾</span></div>
      </div>
    `).join('');
  }

  function updateFatihahStatus() {
    const el = document.getElementById('fatihahStatus');
    if (!el) return;
    if (!navigator.onLine) {
      el.innerHTML = '📡 <strong>Mod Luar Talian:</strong> Video YouTube memerlukan sambungan internet. Anda masih boleh menggunakan <strong>7 MP3 Revisi</strong> dan <strong>Papan Nada Kuron</strong> secara luar talian.';
      return;
    }
    const m = FATIHAH_MAQAM_META[fatihahActiveIdx] || FATIHAH_MAQAM_META[0];
    const w = getFatihahWindow(fatihahActiveIdx);
    el.innerHTML = `${fatihahLoopOne ? '🔁 Mengulang Khas' : '📖 Maqam Aktif'}: <strong>${m.order}. Maqam ${m.name} (${m.arab})</strong> • ${fmtTime(w.start)} → ${fmtTime(w.end)}`;
  }

  function startFatihahWatcher() {
    if (fatihahWatcher) clearInterval(fatihahWatcher);
    fatihahWatcher = setInterval(() => {
      if (!ytFatihahPlayer || !ytFatihahReady) return;
      try {
        if (ytFatihahPlayer.getPlayerState && ytFatihahPlayer.getPlayerState() === 1) {
          const cur = ytFatihahPlayer.getCurrentTime();
          if (fatihahSingleSlice) {
            if (cur >= fatihahSingleSlice.end) {
              if (fatihahLoopOne) {
                ytFatihahPlayer.seekTo(fatihahSingleSlice.start, true);
              } else {
                ytFatihahPlayer.pauseVideo();
                fatihahSingleSlice = null;
                updateFatihahStatus();
                renderMaqamGrid();
              }
            }
          } else if (fatihahLoopOne) {
            const w = getFatihahWindow(fatihahActiveIdx);
            if (cur >= w.end || cur < w.start - 0.5) {
              ytFatihahPlayer.seekTo(w.start, true);
            }
          } else {
            const idx = findFatihahIdxAtTime(cur);
            if (idx !== fatihahActiveIdx) {
              fatihahActiveIdx = idx;
              renderFatihahMaqamGrid();
              updateFatihahStatus();
            }
          }
        }
      } catch (_) {}
    }, 150);
  }

  function buildFatihahPlayer() {
    if (ytFatihahPlayer || !window.YT || !window.YT.Player) return;
    const mount = document.getElementById('ytFatihahPlayer');
    if (!mount) return;
    ytFatihahPlayer = new window.YT.Player('ytFatihahPlayer', {
      videoId: FATIHAH_VIDEO_ID,
      playerVars: {
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin
      },
      events: {
        onReady: () => {
          ytFatihahReady = true;
          startFatihahWatcher();
          updateFatihahStatus();
          if (pendingFatihahIdx !== null) {
            const idx = pendingFatihahIdx;
            pendingFatihahIdx = null;
            playFatihahMaqam(idx);
          }
        },
        onStateChange: (ev) => {
          const btn = document.getElementById('btnFatihahPlay');
          if (ev.data === window.YT.PlayerState.PLAYING) {
            stopSpeech();
            stopHusaryAudio();
            pauseMaqamDeck();
            pauseNazamPlayer();
            if (btn) btn.textContent = '⏸ Jeda Bacaan';
          } else {
            if (btn) btn.textContent = '▶ Main Semua 7 Maqam';
          }
        }
      }
    });
  }

  function ensureFatihahPlayer() {
    updateFatihahStatus();
    if (ytFatihahPlayer) return;
    loadYouTubeApiOnce(buildFatihahPlayer);
  }

  window.playFatihahMaqam = function (idx) {
    stopSpeech();
    stopHusaryAudio();
    pauseMaqamDeck();
    pauseNazamPlayer();
    fatihahActiveIdx = Math.max(0, Math.min(6, idx));
    const w = getFatihahWindow(fatihahActiveIdx);
    fatihahSingleSlice = { idx: fatihahActiveIdx, start: w.start, end: w.end };
    renderFatihahMaqamGrid();
    renderMaqamGrid();
    updateFatihahStatus();
    if (!ytFatihahPlayer || !ytFatihahReady) {
      pendingFatihahIdx = fatihahActiveIdx;
      ensureFatihahPlayer();
      return;
    }
    ytFatihahPlayer.seekTo(w.start, true);
    ytFatihahPlayer.playVideo();
  };

  window.playFatihahInlineByStudioIdx = function (studioIdx) {
    const fIdx = FATIHAH_MAQAM_META.findIndex(m => m.studioIdx === studioIdx);
    fatihahInlineOpen = true;
    updateFatihahWrapperVisibility();
    playFatihahMaqam(fIdx >= 0 ? fIdx : 0);
    const wrap = document.getElementById('fatihahDeckWrapper');
    if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  window.closeFatihahInline = function () {
    fatihahInlineOpen = false;
    fatihahSingleSlice = null;
    pauseFatihahPlayer();
    updateFatihahWrapperVisibility();
    renderMaqamGrid();
  };

  window.toggleFatihahPlay = function () {
    fatihahSingleSlice = null;
    if (!ytFatihahPlayer || !ytFatihahReady) {
      ensureFatihahPlayer();
      return;
    }
    const st = ytFatihahPlayer.getPlayerState ? ytFatihahPlayer.getPlayerState() : -1;
    if (st === 1) ytFatihahPlayer.pauseVideo();
    else ytFatihahPlayer.playVideo();
  };

  window.seekFatihah = function (delta) {
    if (!ytFatihahPlayer || !ytFatihahReady) return;
    const cur = ytFatihahPlayer.getCurrentTime ? ytFatihahPlayer.getCurrentTime() : 0;
    ytFatihahPlayer.seekTo(Math.max(0, cur + delta), true);
  };

  window.setFatihahRate = function (rate) {
    document.querySelectorAll('.fatihah-rate').forEach(b => {
      b.classList.toggle('active', parseFloat(b.dataset.rate) === rate);
    });
    if (ytFatihahPlayer && ytFatihahReady && ytFatihahPlayer.setPlaybackRate) {
      ytFatihahPlayer.setPlaybackRate(rate);
    }
  };

  window.toggleFatihahLoopOne = function () {
    fatihahLoopOne = !fatihahLoopOne;
    const btn = document.getElementById('btnFatihahLoopOne');
    if (btn) {
      btn.classList.toggle('active', fatihahLoopOne);
      btn.textContent = fatihahLoopOne ? '🔁 Ulang Maqam Ini: HIDUP' : '🔁 Ulang Maqam Ini: MATI';
    }
    updateFatihahStatus();
  };

  window.toggleFatihahCompact = function () {
    fatihahCompact = !fatihahCompact;
    const st = document.getElementById('fatihahStage');
    if (st) st.classList.toggle('compact', fatihahCompact);
    const btn = document.getElementById('btnFatihahCompact');
    if (btn) btn.textContent = fatihahCompact ? '📺 Saiz Video: MINI' : '📺 Saiz Video: NORMAL';
  };

  window.toggleFatihahSyncPanel = function () {
    fatihahSyncOpen = !fatihahSyncOpen;
    const p = document.getElementById('fatihahSyncPanel');
    if (p) p.classList.toggle('hidden', !fatihahSyncOpen);
    const btn = document.getElementById('btnFatihahSyncToggle');
    if (btn) btn.classList.toggle('active', fatihahSyncOpen);
    if (fatihahSyncOpen) ensureFatihahPlayer();
    renderFatihahMaqamGrid();
    renderMaqamGrid();
  };

  window.pinFatihahStart = function (idx) {
    if (!ytFatihahPlayer || !ytFatihahReady) {
      ensureFatihahPlayer();
      return;
    }
    const t = +(ytFatihahPlayer.getCurrentTime() || 0).toFixed(1);
    fatihahStarts[idx] = t;
    saveFatihahTimings();
    renderFatihahMaqamGrid();
    renderMaqamGrid();
    updateFatihahStatus();
    const m = FATIHAH_MAQAM_META[idx];
    const msg = document.getElementById('fatihahSyncMsg');
    if (msg) msg.textContent = `📍 ${m.order}. Maqam ${m.name} dikunci bermula pada ${fmtTime(t)} (${t}s)!`;
  };

  window.copyFatihahSyncJson = function () {
    const json = JSON.stringify(fatihahStarts);
    const msg = document.getElementById('fatihahSyncMsg');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(() => {
        if (msg) msg.textContent = '📋 JSON 7 masa Al-Fātiḥah disalin! Tampal di chat untuk ditanam kekal.';
      }).catch(() => window.prompt('Salin JSON 7 masa di bawah:', json));
    } else {
      window.prompt('Salin JSON 7 masa di bawah:', json);
    }
  };

  window.resetFatihahSync = function () {
    fatihahStarts = FATIHAH_MAQAM_META.map(x => x.defaultStart);
    try { localStorage.removeItem(FATIHAH_STORAGE_KEY); } catch (_) {}
    renderFatihahMaqamGrid();
    updateFatihahStatus();
    const msg = document.getElementById('fatihahSyncMsg');
    if (msg) msg.textContent = '🔄 Masa 7 Maqam dikembalikan kepada anggaran lalai.';
  };

  let toastHideTimer = null;
  function showToast(msg) {
    const toast = document.getElementById('toastNotice');
    const msgEl = document.getElementById('toastMsg');
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastHideTimer);
    toastHideTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function enableCopyProtection() {
    const isEditableTarget = (target) =>
      target instanceof Element &&
      Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

    const isInteractiveQuizTarget = (target) =>
      target instanceof Element &&
      Boolean(target.closest('[draggable="true"], .quiz-match-chip, .quiz-match-slot, .quiz-multi-row, .quiz-fill-select'));

    const protectedMsg = 'Kandungan dilindungi. Sila baca secara terus dalam aplikasi 📖';

    ['copy', 'cut', 'contextmenu', 'dragstart'].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        if (isEditableTarget(e.target)) return;
        if (evt === 'dragstart' && isInteractiveQuizTarget(e.target)) return;
        e.preventDefault();
        if (evt === 'copy' || evt === 'cut' || evt === 'contextmenu') {
          showToast(protectedMsg);
        }
      });
    });

    document.addEventListener('selectstart', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    });

    const drawerMq = window.matchMedia('(max-width: 1024px)');
  function syncMobileNavDrawerState() {
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      const p = btn.dataset.dpillar;
      const t = btn.dataset.dtab;
      const activeTabForPillar = p === 'tajwid' ? activeTajwidTab : (p === 'tuhfah' ? activeTuhfahTab : activeMaqamTab);
      const isOn = p === activePillar && t === activeTabForPillar;
      btn.classList.toggle('active', isOn);
      if (isOn) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }
  function setOutsideDrawerInert(isInert) {
    ['header.topbar', 'nav.pillar-bar', '#voiceStrip', '#pillar-tajwid', '#pillar-tuhfah', '#pillar-maqam', '.bottom-home-bar', 'footer.app-footer'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) el.inert = isInert;
    });
  }
  function openMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    const closeBtn = document.getElementById('closeDrawerBtn');
    if (!dr || !bd) return;
    syncMobileNavDrawerState();
    dr.inert = false;
    dr.classList.add('open');
    dr.setAttribute('role', 'dialog');
    dr.setAttribute('aria-modal', 'true');
    bd.classList.remove('hidden');
    setOutsideDrawerInert(true);
    document.body.classList.add('drawer-open');
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'true');
    if (closeBtn) closeBtn.focus();
  }
  function closeMobileNavDrawer(restoreFocus = true) {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    if (!dr || !bd) return;
    const wasOpen = dr.classList.contains('open');
    dr.classList.remove('open');
    dr.removeAttribute('aria-modal');
    bd.classList.add('hidden');
    setOutsideDrawerInert(false);
    document.body.classList.remove('drawer-open');
    if (drawerMq.matches) dr.inert = true;
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && hdrBtn && drawerMq.matches) hdrBtn.focus();
  }
  function setupMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    if (dr && drawerMq.matches) dr.inert = true;
    document.getElementById('headerMenuBtn')?.addEventListener('click', () => {
      if (dr?.classList.contains('open')) closeMobileNavDrawer(true);
      else openMobileNavDrawer();
    });
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.getElementById('drawerBackdrop')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.dpillar;
        const t = btn.dataset.dtab;
        closeMobileNavDrawer(false);
        if (p) switchPillar(p, false);
        if (p === 'tajwid' && t) switchTajwidTab(t, true);
        else if (p === 'tuhfah' && t) switchTuhfahTab(t, true);
        else if (p === 'maqam' && t) switchMaqamTab(t, true);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dr?.classList.contains('open')) closeMobileNavDrawer(true);
    });
    if (dr) {
      let sx = 0, sy = 0, tr = false;
      dr.addEventListener('touchstart', e => {
        if (!drawerMq.matches || !dr.classList.contains('open') || e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tr = true;
      }, { passive: true });
      dr.addEventListener('touchend', e => {
        if (!tr || e.changedTouches.length !== 1) return;
        tr = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) closeMobileNavDrawer(true);
      }, { passive: true });
    }
    const syncInert = () => { if (dr) dr.inert = drawerMq.matches && !dr.classList.contains('open'); };
    if (drawerMq.addEventListener) drawerMq.addEventListener('change', syncInert);
    syncMobileNavDrawerState();
  }

  document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = String(e.key || '').toLowerCase();
      if (['c', 'x', 'a', 's', 'u'].includes(key)) {
        if ((key === 'c' || key === 'x' || key === 'a') && isEditableTarget(e.target)) {
          return;
        }
        e.preventDefault();
        showToast(protectedMsg);
      }
    });
  }

  // ===== INITIALIZATION =====
  document.addEventListener('DOMContentLoaded', () => {
    enableCopyProtection();
    initPrefs();
    loadBaitTimings();
    loadFatihahTimings();

    // Keyboard shortcut: SPACE marks next bait when Tap-Sync studio is open
    const drawerMq = window.matchMedia('(max-width: 1024px)');
  function syncMobileNavDrawerState() {
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      const p = btn.dataset.dpillar;
      const t = btn.dataset.dtab;
      const activeTabForPillar = p === 'tajwid' ? activeTajwidTab : (p === 'tuhfah' ? activeTuhfahTab : activeMaqamTab);
      const isOn = p === activePillar && t === activeTabForPillar;
      btn.classList.toggle('active', isOn);
      if (isOn) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }
  function setOutsideDrawerInert(isInert) {
    ['header.topbar', 'nav.pillar-bar', '#voiceStrip', '#pillar-tajwid', '#pillar-tuhfah', '#pillar-maqam', '.bottom-home-bar', 'footer.app-footer'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) el.inert = isInert;
    });
  }
  function openMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    const closeBtn = document.getElementById('closeDrawerBtn');
    if (!dr || !bd) return;
    syncMobileNavDrawerState();
    dr.inert = false;
    dr.classList.add('open');
    dr.setAttribute('role', 'dialog');
    dr.setAttribute('aria-modal', 'true');
    bd.classList.remove('hidden');
    setOutsideDrawerInert(true);
    document.body.classList.add('drawer-open');
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'true');
    if (closeBtn) closeBtn.focus();
  }
  function closeMobileNavDrawer(restoreFocus = true) {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    if (!dr || !bd) return;
    const wasOpen = dr.classList.contains('open');
    dr.classList.remove('open');
    dr.removeAttribute('aria-modal');
    bd.classList.add('hidden');
    setOutsideDrawerInert(false);
    document.body.classList.remove('drawer-open');
    if (drawerMq.matches) dr.inert = true;
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && hdrBtn && drawerMq.matches) hdrBtn.focus();
  }
  function setupMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    if (dr && drawerMq.matches) dr.inert = true;
    document.getElementById('headerMenuBtn')?.addEventListener('click', () => {
      if (dr?.classList.contains('open')) closeMobileNavDrawer(true);
      else openMobileNavDrawer();
    });
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.getElementById('drawerBackdrop')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.dpillar;
        const t = btn.dataset.dtab;
        closeMobileNavDrawer(false);
        if (p) switchPillar(p, false);
        if (p === 'tajwid' && t) switchTajwidTab(t, true);
        else if (p === 'tuhfah' && t) switchTuhfahTab(t, true);
        else if (p === 'maqam' && t) switchMaqamTab(t, true);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dr?.classList.contains('open')) closeMobileNavDrawer(true);
    });
    if (dr) {
      let sx = 0, sy = 0, tr = false;
      dr.addEventListener('touchstart', e => {
        if (!drawerMq.matches || !dr.classList.contains('open') || e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tr = true;
      }, { passive: true });
      dr.addEventListener('touchend', e => {
        if (!tr || e.changedTouches.length !== 1) return;
        tr = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) closeMobileNavDrawer(true);
      }, { passive: true });
    }
    const syncInert = () => { if (dr) dr.inert = drawerMq.matches && !dr.classList.contains('open'); };
    if (drawerMq.addEventListener) drawerMq.addEventListener('change', syncInert);
    syncMobileNavDrawerState();
  }

  document.addEventListener('keydown', (e) => {
      if (!tapSyncOpen || activePillar !== 'tuhfah') return;
      if (e.code !== 'Space') return;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      tapSyncMarkNext();
    });

    // Wire audio stage highlight for Maqam deck
    const mainAud = document.getElementById('mainAudio');
    if (mainAud) {
      mainAud.volume = 0.80;
      mainAud.addEventListener('play', () => {
        stopSpeech();
        stopHusaryAudio();
        pauseNazamPlayer();
        pauseFatihahPlayer();
      });
      mainAud.addEventListener('timeupdate', () => {
        const cyc = mainAud.currentTime % 48;
        const st = Math.min(3, Math.floor(cyc / 12));
        document.querySelectorAll('#stagePills .stage-pill').forEach((el, i) => {
          el.classList.toggle('now', !mainAud.paused && i === st);
        });
      });
    }

    // Wire Tuhfah search & filter
    const baitSearch = document.getElementById('baitSearch');
    const baitFilter = document.getElementById('baitSectionFilter');
    if (baitSearch) baitSearch.addEventListener('input', renderTuhfahBaits);
    if (baitFilter) baitFilter.addEventListener('change', renderTuhfahBaits);

    // Render all 3 pillars cleanly
    renderVoiceSelector();
    renderLessons('asas');
    renderLessons('lanjutan');
    renderLetters();
    renderAllQuizViews();

    initTuhfahInfographics();
    renderTuhfahBaits();

    renderMaqamGrid();
    renderFatihahMaqamGrid();
    renderFatihahAyahList();
    renderScalePanel();
    renderMaqamMatrix();
    newEarQuiz(false);

    // Activate persisted/default pillar & subtabs without initial scroll jump
    switchPillar(activePillar, false);
    switchTajwidTab(activeTajwidTab, false);
    switchTuhfahTab(activeTuhfahTab, false);
    switchMaqamTab(activeMaqamTab, false);
    setupMobileNavDrawer();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });

  const TRANSLIT_CONSONANTS = [
    ['ا / أ / إ', '— (awal) / ’', 'al-Qur’ān, idhā, ikhfā’, iẓhār'],
    ['ب', 'b', 'bāb, bayyinah, al-Bayyātī'],
    ['ت', 't', 'tajwīd, tartīl, tuhfah'],
    ['ث', 'th', 'al-muthamman, thawāb, mithl'],
    ['ج', 'j', 'jauf, jahr, al-Jazariyyah'],
    ['ح', 'ḥ', 'ḥalq, al-Ḥijāz, iḥsān'],
    ['خ', 'kh', 'makhraj, ikhfā’, khayr'],
    ['د', 'd', 'idghām, madd, qalqalah dāl'],
    ['ذ', 'dh', 'dhikr, al-adhān, dhalq'],
    ['ر', 'r', 'al-Raḥmān, Rast, tarqīq'],
    ['ز', 'z', 'zalqiyyah, al-mīzān, Sīkāh'],
    ['س', 's', 'sukun, istifāl, saktah'],
    ['ش', 'sy', 'tafasy-syī, syafawī, syaddah'],
    ['ص', 'ṣ', 'ṣifat, al-Ṣabā, iṣmāt'],
    ['ض', 'ḍ', 'ḍād, iḍṭibāq, farḍ'],
    ['ط', 'ṭ', 'Tuḥfatul-Aṭfāl, iṭbāq, tawassuṭ'],
    ['ظ', 'ẓ', 'iẓhār, lafẓ al-jalālah, ‘aẓīm'],
    ['ع', '‘', 'al-‘Ajam, ma‘nā, isti‘lā’'],
    ['غ', 'gh', 'ghunnah, idghām bi-ghunnah'],
    ['ف', 'f', 'al-aṭfāl, waqf, tafkhīm'],
    ['ق', 'q', 'qalqalah, maqām, al-Qur’ān'],
    ['ك', 'k', 'sukūn, al-Kurd, ḥarakah'],
    ['ل', 'l', 'al-lām, qamariyyah, tarannum'],
    ['م', 'm', 'mīm sākinah, maqāmāt, madd'],
    ['ن', 'n', 'nūn sākinah, tanwīn, Nahāwand'],
    ['هـ', 'h', 'hams, hā’, al-hidāyah'],
    ['و', 'w', 'wāw maddiyyah, waqf, wasal'],
    ['ي', 'y', 'yā’ līnah, syafawiyyah, qamariyyah'],
    ['ة', 'h / t', 'tuḥfah (waqaf) · tuḥfat al-aṭfāl (iḍāfah)'],
    ['ء', '’', 'al-madd al-wājib, ikhfā’, qirā’ah'],
  ];

  window.openTranslitModal = function () {
    const body = document.getElementById('translitModalBody');
    const modal = document.getElementById('translitModal');
    if (!body || !modal) return;
    const half = Math.ceil(TRANSLIT_CONSONANTS.length / 2);
    const renderRows = (rows) => rows.map(([ar, rumi, ex]) => `
      <tr>
        <td class="translit-ar-glyph" dir="rtl" lang="ar">${escHtml(ar)}</td>
        <td><span class="translit-rumi-code">${escHtml(rumi)}</span></td>
        <td><em>${escHtml(ex)}</em></td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div class="translit-intro">
        <h2>Piawaian Transliterasi Arab–Rumi <em>Akademi Al-Qur’an 3-dalam-1</em></h2>
        <p>Aplikasi ini menggunakan sistem transliterasi ilmiah <strong>Akademik Nusantara / JAKIM–DBP</strong> (berasaskan jadual Library of Congress dengan penyesuaian konsonan Melayu seperti <strong>sy</strong> bagi <em>ش</em>), agar bacaan istilah tajwid, nama sifat huruf, bait <em>Tuḥfatul-Aṭfāl</em> serta nama maqām tarannum kekal seragam dan tepat.</p>
      </div>
      <div>
        <h3 class="translit-section-title">1. Jadual Padanan Konsonan Arab – Rumi (30 Huruf &amp; Tanda)</h3>
        <div class="translit-two-col">
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(0, half))}</tbody></table></div>
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(half))}</tbody></table></div>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">2. Vokal Pendek, Vokal Panjang (Mad), Diftong &amp; Syaddah</h3>
        <div class="translit-table-wrap">
          <table class="translit-table">
            <thead><tr><th>Kategori</th><th>Tanda / Gabungan</th><th>Padanan Rumi</th><th>Contoh Penggunaan</th></tr></thead>
            <tbody>
              <tr><td>Vokal Pendek</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">فَتْحَة · كَسْرَة · ضَمَّة</span></td><td><span class="translit-rumi-code">a · i · u</span></td><td><em>madd, jahr, sukūn</em></td></tr>
              <tr><td>Vokal Panjang (Mad)</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ا / ى · ي · و</span></td><td><span class="translit-rumi-code">ā · ī · ū</span></td><td><em>Bayyātī, Nahāwand, Ṣabā</em></td></tr>
              <tr><td>Diftong</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ـَوْ · ـَيْ</span></td><td><span class="translit-rumi-code">aw · ay</span></td><td><em>jauf (jawf), bayt, ‘ayn</em></td></tr>
              <tr><td>Syaddah / Tasydīd</td><td>Huruf berganda</td><td><span class="translit-rumi-code">dd, nn, -iyy / -iyyah</span></td><td><em>madd, ghunnah, qamariyyah</em></td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">3. Kaedah Penulisan &amp; Talaqqi Musyafahah</h3>
        <ul class="translit-rules-list">
          <li><strong>Kata Sandang (<em>Alif-Lām</em> / الـ):</strong> Ditulis secara seragam dengan <strong>al-</strong> tanpa asimilasi syamsiah bagi menampakkan struktur akar istilah tajwid (cth: <em>al-Raḥmān</em>, <em>al-Ṣabā</em>, <em>al-Syamsiyyah</em>).</li>
          <li><strong>Pembezaan <em>‘Ayn</em> (‘) dan <em>Hamzah</em> (’):</strong> Konsonan <strong>ع</strong> diwakili koma terbalik membuka (<strong>‘</strong>, cth: <em>isti‘lā’</em>, <em>maqṭa‘</em>), manakala hamzah tengah/akhir <strong>ء</strong> diwakili apostrof menutup (<strong>’</strong>, cth: <em>al-Qur’ān</em>, <em>ikhfā’</em>).</li>
          <li><strong>Istilah Tajwid Baku vs Rumi Ilmiah:</strong> Istilah umum yang lazim dalam penulisan tajwid Nusantara kekal mudah dibaca, manakala sebutan tepat makhraj &amp; hukum wajib disemak bersama guru bertauliah melalui talaqqi musyafahah.</li>
        </ul>
      </div>
    `;
    modal.classList.remove('hidden');
  };

  window.closeTranslitModal = function () {
    const modal = document.getElementById('translitModal');
    if (modal) modal.classList.add('hidden');
  };

  const drawerMq = window.matchMedia('(max-width: 1024px)');
  function syncMobileNavDrawerState() {
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      const p = btn.dataset.dpillar;
      const t = btn.dataset.dtab;
      const activeTabForPillar = p === 'tajwid' ? activeTajwidTab : (p === 'tuhfah' ? activeTuhfahTab : activeMaqamTab);
      const isOn = p === activePillar && t === activeTabForPillar;
      btn.classList.toggle('active', isOn);
      if (isOn) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }
  function setOutsideDrawerInert(isInert) {
    ['header.topbar', 'nav.pillar-bar', '#voiceStrip', '#pillar-tajwid', '#pillar-tuhfah', '#pillar-maqam', '.bottom-home-bar', 'footer.app-footer'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) el.inert = isInert;
    });
  }
  function openMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    const closeBtn = document.getElementById('closeDrawerBtn');
    if (!dr || !bd) return;
    syncMobileNavDrawerState();
    dr.inert = false;
    dr.classList.add('open');
    dr.setAttribute('role', 'dialog');
    dr.setAttribute('aria-modal', 'true');
    bd.classList.remove('hidden');
    setOutsideDrawerInert(true);
    document.body.classList.add('drawer-open');
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'true');
    if (closeBtn) closeBtn.focus();
  }
  function closeMobileNavDrawer(restoreFocus = true) {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    if (!dr || !bd) return;
    const wasOpen = dr.classList.contains('open');
    dr.classList.remove('open');
    dr.removeAttribute('aria-modal');
    bd.classList.add('hidden');
    setOutsideDrawerInert(false);
    document.body.classList.remove('drawer-open');
    if (drawerMq.matches) dr.inert = true;
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && hdrBtn && drawerMq.matches) hdrBtn.focus();
  }
  function setupMobileNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    if (dr && drawerMq.matches) dr.inert = true;
    document.getElementById('headerMenuBtn')?.addEventListener('click', () => {
      if (dr?.classList.contains('open')) closeMobileNavDrawer(true);
      else openMobileNavDrawer();
    });
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.getElementById('drawerBackdrop')?.addEventListener('click', () => closeMobileNavDrawer(true));
    document.querySelectorAll('.drawer-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.dpillar;
        const t = btn.dataset.dtab;
        closeMobileNavDrawer(false);
        if (p) switchPillar(p, false);
        if (p === 'tajwid' && t) switchTajwidTab(t, true);
        else if (p === 'tuhfah' && t) switchTuhfahTab(t, true);
        else if (p === 'maqam' && t) switchMaqamTab(t, true);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dr?.classList.contains('open')) closeMobileNavDrawer(true);
    });
    if (dr) {
      let sx = 0, sy = 0, tr = false;
      dr.addEventListener('touchstart', e => {
        if (!drawerMq.matches || !dr.classList.contains('open') || e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tr = true;
      }, { passive: true });
      dr.addEventListener('touchend', e => {
        if (!tr || e.changedTouches.length !== 1) return;
        tr = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) closeMobileNavDrawer(true);
      }, { passive: true });
    }
    const syncInert = () => { if (dr) dr.inert = drawerMq.matches && !dr.classList.contains('open'); };
    if (drawerMq.addEventListener) drawerMq.addEventListener('change', syncInert);
    syncMobileNavDrawerState();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.closeTranslitModal();
  });
})();
