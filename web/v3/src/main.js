/**
 * Pokopia V3 Main Orchestrator (Polished Edition)
 * - Fixed profile.activeCharacter (Capybara <-> Duck switching works 100% live & persists!)
 * - Supports 10 Zero-Clipping 3D Wardrobe Accessories (5 Core GEAR_CATALOG + 5 V3 Extra Starter Accessories + Free Try-On!)
 * - Auto-hides bottom navigation dock during focused Mission / Wardrobe / House modes for spacious kid-friendly layout!
 */
import * as THREE from 'three';
import { PokopiaSceneEngine } from './engine/sceneEngine.js';
import { PokopiaAssetManager, FURNITURE_CATALOG, V3_EXTRA_GEAR_CATALOG, TACTICAL_DISPLAY_OVERRIDES, HQ_SKIN_CATALOG, resolveHqSkin } from './engine/assetManager.js';
import { PokopiaSound } from './engine/soundFx.js';
import { IslandWorld } from './worlds/islandWorld.js';
import { WardrobeStage } from './worlds/wardrobeStage.js';
import { SubjectStageWorld } from './worlds/subjectStages.js';
import { CozyHouseWorld } from './worlds/cozyHouse.js';
import { PhotoDroneController } from './worlds/photoDrone.js';
import { MissionController } from './ui/missionController.js';
import { ModalsController } from './ui/modalsController.js';
import { getGrade4PinyinSummary } from './content/grade4Pinyin.js';
import {
  EconomyV3,
  HQ_SKIN_COIN_PRICES,
  GEAR_COIN_PRICES,
  FURNITURE_COIN_PRICES,
  HOUSE_THEME_CATALOG,
  V3_BOX_THEME,
} from './engine/economyV3.js';
import { ChapterManager } from './engine/chapterManager.js';

const { core, constants } = window.BlockAgentEngine;
const V3_EXTRA_EQUIP_KEY = 'pokopia_v3_extra_equipped_v2';
const V3_TACTICAL_UNLOCKS_KEY = 'pokopia_v3_tactical_unlocks_v1';
const V3_ACTIVE_GRADE_KEY = 'pokopia_v3_active_grade_v1';

const GRADE_META = {
  grade2: {
    id: 'grade2',
    shortLabel: '二年级',
    label: '二年级上册',
    icon: '🎒',
    desc: '人教语数 · 福建版英语 · 苏教科学 · 拼音特训',
    subjects: ['chinese', 'math', 'english', 'science', 'pinyin'],
  },
  grade4: {
    id: 'grade4',
    shortLabel: '四年级',
    label: '四年级上册',
    icon: '🚀',
    desc: '古诗阅读 · 大数乘除 · 高频英语 · 科学探索 · 拼音进阶',
    subjects: ['chinese', 'math', 'english', 'science', 'pinyin'],
  },
};

class PokopiaApp {
  constructor() {
    this.storage = core.createWebStorageAdapter();
    this.store = core.createWorkspaceStore({ storage: this.storage });
    this.growth = core.createGrowthHub({ storage: this.storage });
    this.growth.syncFromStore(this.store);
    this.economy = new EconomyV3(this.store, this.growth);
    this.chapters = new ChapterManager(this.store);

    this.sound = new PokopiaSound();
    this.sound.setMuted(Boolean(this.store.getProfile().soundMuted));

    this.canvas = document.getElementById('pokopia-canvas');
    this.engine = new PokopiaSceneEngine(this.canvas);
    this.assets = new PokopiaAssetManager();

    this.view = 'island';
    this.worlds = {};
    this._worldInitPromises = {};
    this._viewSwitchSeq = 0;
    this.combatCtx = null;
    this.startEpoch = Date.now();
    this.eyeWarningShown = false;
    this.eyeRestPending = false;
    this._wardrobeTab = null;
    this._wardrobeAngle = 'iso';
    this._wardrobePose = 'Idle';
    this._wardrobePresetsOpen = false;
    this._houseResetArmed = false;
    this._houseResetTimer = null;
    this._houseDockCollapsed = false;
    this._houseDockTab = 'furniture'; // 'furniture' | 'theme'
    this._housePreviewTheme = null;
    this._deferredInstallPrompt = null;
    this._setupPwaInstall();

    // Independent V3 extra-cosmetic slot overrides & step-by-step soldier progression unlocks (never mutates frozen core!)
    this.v3UnlockedIds = this._loadV3Unlocks();
    this.v3ExtraSlots = this._loadExtraSlots();
    this.tryOnOverrides = {}; // Temporary free try-on preview inside Wardrobe!

    this.missionCtrl = new MissionController(this);
    this.modalsCtrl = new ModalsController(this);

    window.__POKOPIA_APP__ = this;
  }

  _loadV3Unlocks() {
    const base = new Set(['hq_duck_classic', 'hq_capy_navy', 'head_flower_halo']); // Signature 2K HQ Blind-Box models + casual headset unlocked on Day 1!
    try {
      const raw = localStorage.getItem(V3_TACTICAL_UNLOCKS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach((id) => base.add(id));
      }
    } catch (_e) {}
    return base;
  }

  _saveV3Unlocks() {
    try {
      localStorage.setItem(V3_TACTICAL_UNLOCKS_KEY, JSON.stringify([...this.v3UnlockedIds]));
    } catch (_e) {}
  }

  _loadExtraSlots() {
    try {
      const raw = localStorage.getItem(V3_EXTRA_EQUIP_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_e) {}
    // Default Day-1 Casual Island Explorer Look (no soldier helmet/weapon yet -> earn Stars to gear up!)
    return {
      head: '__NONE__',
      eyes: '__NONE__',
      back: '__NONE__',
      blaster: '__NONE__',
      shield: '__NONE__',
    };
  }

  _saveExtraSlots() {
    try {
      localStorage.setItem(V3_EXTRA_EQUIP_KEY, JSON.stringify(this.v3ExtraSlots));
    } catch (_e) {}
  }

  getActiveHeroId() {
    const p = this.store.getProfile();
    return p.activeCharacter || p.activeCharacterId || 'duck';
  }

  getAvailableGrades() {
    if (typeof this.store.getAvailableGrades === 'function') {
      const list = this.store.getAvailableGrades() || [];
      if (Array.isArray(list) && list.length > 0) {
        return list.map((g) => {
          const fallback = GRADE_META[g.id] || GRADE_META.grade2;
          const baseSubjects = Array.isArray(g.subjects) && g.subjects.length ? [...g.subjects] : [...fallback.subjects];
          if (!baseSubjects.includes('pinyin')) baseSubjects.push('pinyin');
          return {
            ...fallback,
            ...g,
            desc: fallback.desc,
            subjects: baseSubjects,
          };
        });
      }
    }
    return [GRADE_META.grade2, GRADE_META.grade4];
  }

  getActiveGrade() {
    if (typeof this.store.getActiveGrade === 'function') {
      const g = this.store.getActiveGrade();
      if (g === 'grade2' || g === 'grade4') return g;
    }
    try {
      const saved = localStorage.getItem(V3_ACTIVE_GRADE_KEY);
      if (saved === 'grade2' || saved === 'grade4') return saved;
    } catch (_e) {}
    return 'grade2';
  }

  getSubjectsForGrade(gradeId = this.getActiveGrade()) {
    if (typeof this.store.getSubjectsForGrade === 'function') {
      const list = this.store.getSubjectsForGrade(gradeId);
      if (Array.isArray(list) && list.length > 0) {
        return list.includes('pinyin') ? list : [...list, 'pinyin'];
      }
    }
    const found = this.getAvailableGrades().find((g) => g.id === gradeId);
    return found ? found.subjects : GRADE_META.grade2.subjects;
  }

  getActivePinyinSummary() {
    if (this.getActiveGrade() === 'grade4') {
      return getGrade4PinyinSummary();
    }
    return this.store.getPinyinSummary();
  }

  async setActiveGrade(gradeId) {
    const nextGrade = gradeId === 'grade4' ? 'grade4' : 'grade2';
    if (typeof this.store.setActiveGrade === 'function') {
      this.store.setActiveGrade(nextGrade);
    }
    try {
      localStorage.setItem(V3_ACTIVE_GRADE_KEY, nextGrade);
    } catch (_e) {}

    this.growth.syncFromStore(this.store);
    const subjects = this.getSubjectsForGrade(nextGrade);
    this.worlds.island?.setActiveGrade?.(nextGrade, subjects);
    this.refreshHud();

    if (this.view === 'mission' && this.missionCtrl?.subject) {
      if (!subjects.includes(this.missionCtrl.subject)) {
        this.switchView('island');
      } else {
        await this.openSubject(this.missionCtrl.subject);
      }
    }
    this.modalsCtrl?.refreshIfOpen?.();

    const meta = this.getAvailableGrades().find((g) => g.id === nextGrade) || GRADE_META[nextGrade];
    this.showToast(`${meta.icon} 已切换到【${meta.label}】学习生态岛！`, 2400);
    return nextGrade;
  }

  getEffectiveSlotMap(includeTryOn = false) {
    const base = { ...(this.store.getProfile().equippedGear || {}) };
    for (const [slot, gid] of Object.entries(this.v3ExtraSlots)) {
      if (gid === '__NONE__') base[slot] = null;
      else if (gid) base[slot] = gid;
    }
    if (includeTryOn) {
      for (const [slot, gid] of Object.entries(this.tryOnOverrides)) {
        if (gid) base[slot] = gid;
      }
    }
    return base;
  }

  getEquippedGearIds(includeTryOn = false) {
    return Object.values(this.getEffectiveSlotMap(includeTryOn)).filter(Boolean);
  }

  getProgressMap() {
    const activeGrade = this.getActiveGrade();
    const map = {};
    for (const subj of ['chinese', 'math', 'english', 'science']) {
      const ov = this.chapters.getSubjectOverview(activeGrade, subj);
      const activeFrac = ov.allCompleted ? 0 : (ov.activeProgressCurrent / Math.max(1, ov.activeProgressTotal));
      map[subj] = Math.min(1, (ov.completedCount + activeFrac) / Math.max(1, ov.totalChapters));
    }
    const py = this.getActivePinyinSummary();
    const done = (py.completedDrillIds || []).length;
    const pyDraft = this.economy.getPinyinDraft(activeGrade);
    const pyFrac = pyDraft ? pyDraft.idx / Math.max(1, pyDraft.total) : 0;
    map.pinyin = py.totalDrills > 0 ? Math.min(1, (done + pyFrac) / py.totalDrills) : 0;
    return map;
  }

  async boot() {
    const fill = document.getElementById('loading-fill');
    const status = document.getElementById('loading-status');
    const setProgress = (pct, msg) => {
      if (fill) fill.style.width = `${pct}%`;
      if (status) status.textContent = msg;
    };

    try {
      const heroId = this.getActiveHeroId();
      const gearIds = this.getEquippedGearIds();

      setProgress(15, '正在唤醒小黄鸭和生态岛小伙伴...');
      await this.assets.preloadCoreAssets(heroId, gearIds, (done, total) => {
        const pct = 15 + Math.round((done / Math.max(1, total)) * 55);
        setProgress(pct, `正在加载生态岛场景（${done}/${total}）...`);
      });

      setProgress(76, '正在搭好阳光生态岛和五座学科地标...');
      this.worlds.island = new IslandWorld(this.engine, this.assets, this.sound, {
        onLandmarkEnter: (id) => this.openSubject(id),
        onEasterEggClick: () => {
          this.showCheerBanner('✨ 发现每日黄金蒲公英彩蛋！');
        },
      });
      await this.worlds.island.init(heroId, gearIds, this.getProgressMap());
      this.worlds.island.setActiveGrade(this.getActiveGrade(), this.getSubjectsForGrade());
      this.engine.worldRoot.add(this.worlds.island.group);

      // Wardrobe, Mission Stages, and Cozy House initialize lazily on first click -> ultra-fast first paint!
      this.photoDrone = new PhotoDroneController(this.engine, this.assets, this.sound);
      await this.photoDrone.init();

      this.engine.addUpdatable((dt, elapsed) => {
        if (this.view === 'island') {
          this.worlds.island.update(dt, elapsed);
          this._updateLandmarkLabels();
        } else if (this.worlds[this.view]?.update) {
          this.worlds[this.view].update(dt, elapsed);
        }
        this.photoDrone?.update(dt, elapsed);
      });

      this._bindHudEvents();
      this.refreshHud();
      await this.switchView('island');
      this.engine.start();

      setInterval(() => this._tickEyeTimer(), 1000);
      this._registerServiceWorker();

      setProgress(100, '欢迎来到积木特工队生态岛！');
      setTimeout(() => {
        const ls = document.getElementById('loading-screen');
        if (ls) {
          ls.style.opacity = '0';
          setTimeout(() => ls.classList.add('hidden'), 420);
        }
        document.getElementById('top-hud')?.classList.remove('hidden');
        document.getElementById('bottom-dock')?.classList.remove('hidden');
      }, 220);
    } catch (err) {
      console.error('[PokopiaV3 Boot Error]', err);
      if (status) status.textContent = `加载出错：${err.message}`;
    }
  }

  _setQuestPopoverOpen(open) {
    const questBtn = document.getElementById('btn-quest-hub');
    const pop = document.getElementById('subject-popover');
    const caret = questBtn?.querySelector('.quest-hub-caret');
    pop?.classList.toggle('hidden', !open);
    questBtn?.setAttribute('aria-expanded', String(Boolean(open)));
    if (caret) caret.textContent = open ? '▴' : '▾';
  }

  _bindHudEvents() {
    const questBtn = document.getElementById('btn-quest-hub');
    const pop = document.getElementById('subject-popover');
    questBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.playPop();
      const willOpen = pop?.classList.contains('hidden');
      this._setQuestPopoverOpen(willOpen);
    });
    document.addEventListener('click', (e) => {
      if (pop && !pop.classList.contains('hidden') && !e.target.closest?.('#quest-hub-wrap')) {
        this._setQuestPopoverOpen(false);
      }
    });
    document.querySelectorAll('#subject-popover .subj-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._setQuestPopoverOpen(false);
        this.sound.playPop();
        this.openSubject(btn.dataset.subj);
      });
    });

    document.getElementById('btn-hero-quick')?.addEventListener('click', () => {
      this.sound.playPop();
      this.switchView('wardrobe');
    });

    document.getElementById('btn-grade-switch')?.addEventListener('click', () => {
      this.sound.playPop();
      this.openModal('grade');
    });

    document.getElementById('btn-install-app')?.addEventListener('click', () => {
      this.sound.playPop();
      this.triggerInstallApp();
    });

    document.getElementById('btn-climate')?.addEventListener('click', () => {
      const c = this.engine.cycleClimate();
      const btn = document.getElementById('btn-climate');
      if (btn) btn.textContent = `${c.icon} ${c.label}`;
      this.sound.playPop();
      this.showToast(`天气已切换：${c.icon} ${c.label}`);
    });

    document.getElementById('btn-sound')?.addEventListener('click', () => {
      const profile = this.store.toggleMute();
      const muted = Boolean(profile.soundMuted);
      this.sound.setMuted(muted);
      if (!muted) this.sound.playPop();
      this.refreshHud();
      this.showToast(muted ? '🔇 声音已静音' : '🔊 声音已开启', 1600);
    });

    document.querySelectorAll('.dock-btn[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playPop();
        const target = btn.dataset.view;
        if (target === 'island' || target === 'wardrobe' || target === 'house') {
          this.switchView(target);
        } else {
          this.openModal(target);
        }
      });
    });

    document.getElementById('btn-photo-drone')?.addEventListener('click', () => {
      this.triggerPhotoDrone();
    });

    document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') this.closeModal();
    });

    // Global Escape key: cleanly dismiss whichever overlay/popover/drone is currently open!
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const modalOpen = !document.getElementById('modal-backdrop')?.classList.contains('hidden');
      if (modalOpen) {
        this.closeModal();
        return;
      }
      if (this.photoDrone?.active) {
        this.closePhotoDrone();
        return;
      }
      if (pop && !pop.classList.contains('hidden')) {
        this._setQuestPopoverOpen(false);
      }
    });
  }

  getCollectedBlindBoxes() {
    this.growth.syncFromStore(this.store);
    const arch = this.growth.getGrowthArchive();
    return (arch.blindBoxes || [])
      .filter((b) => b.collected)
      .map((b, idx) => {
        const theme = V3_BOX_THEME[b.id] || Object.values(V3_BOX_THEME)[idx % 8] || { icon: '🎁', alias: b.name };
        return {
          id: b.id,
          name: b.name,
          alias: theme.alias || b.name,
          icon: theme.icon || '🎁',
          img: theme.img || '',
          rarity: b.rarity || 'SSR',
          quote: b.quote || '已陈列在温馨小屋金色盲盒展示柜里！',
          count: b.count || 1,
        };
      });
  }

  getMistakeCountsBySubject() {
    const activeGrade = this.getActiveGrade();
    const enabled = this.getSubjectsForGrade(activeGrade);
    const counts = { chinese: 0, math: 0, english: 0, science: 0, pinyin: 0, total: 0 };
    for (const s of enabled) {
      if (s === 'pinyin') {
        counts.pinyin = this.economy.getPinyinMistakes(activeGrade).length;
      } else {
        counts[s] = (this.store.getMistakes(s) || []).length;
      }
      counts.total += counts[s];
    }
    return counts;
  }

  refreshHud() {
    const profile = this.store.getProfile();
    const activeId = this.getActiveHeroId();
    const archive = this.growth.getGrowthArchive();
    const heroMeta = constants.CHARACTER_CATALOG.find((c) => c.id === activeId) || constants.CHARACTER_CATALOG[0];

    const emojiEl = document.getElementById('hud-hero-emoji');
    const nameEl = document.getElementById('hud-hero-name');
    if (emojiEl) emojiEl.textContent = activeId === 'capybara' ? '🦫' : '🦆';
    if (nameEl) nameEl.textContent = heroMeta.name;

    const wallet = this.economy.getWallet();
    document.getElementById('hud-stars').textContent = String(wallet.stars || 0);
    document.getElementById('hud-parts').textContent = String(wallet.coins || 0);
    document.getElementById('hud-capsules').textContent = String(wallet.capsules || 0);
    const statsPill = document.querySelector('.pill-stats');
    if (statsPill) statsPill.title = '⭐ 累计荣誉星光（只增不减） · 🧱 积木币（可买皮肤与小屋装扮） · 🎁 待拆盲盒';

    const soundBtn = document.getElementById('btn-sound');
    if (soundBtn) {
      soundBtn.textContent = profile.soundMuted ? '🔇' : '🔊';
      soundBtn.title = profile.soundMuted ? '点击开启声音' : '点击静音';
      soundBtn.setAttribute('aria-label', soundBtn.title);
    }

    const activeGrade = this.getActiveGrade();
    const enabledSubjects = this.getSubjectsForGrade(activeGrade);
    const gradeMeta = this.getAvailableGrades().find((g) => g.id === activeGrade) || GRADE_META[activeGrade];
    const gradeBtn = document.getElementById('btn-grade-switch');
    const gradeIconEl = document.getElementById('hud-grade-icon');
    const gradeLblEl = document.getElementById('hud-grade-label');
    if (gradeBtn) gradeBtn.classList.toggle('grade4', activeGrade === 'grade4');
    if (gradeIconEl) gradeIconEl.textContent = gradeMeta.icon || (activeGrade === 'grade4' ? '🚀' : '🎒');
    if (gradeLblEl) gradeLblEl.textContent = gradeMeta.shortLabel || (activeGrade === 'grade4' ? '四年级' : '二年级');

    const eyeEl = document.getElementById('eye-timer');
    if (eyeEl) eyeEl.title = `${gradeMeta.shortLabel} 20 分钟护眼专注计时`;

    document.querySelectorAll('#subject-popover .subj-pill').forEach((btn) => {
      const subj = btn.dataset.subj;
      btn.classList.toggle('hidden', !enabledSubjects.includes(subj));
    });

    const mistakeCounts = this.getMistakeCountsBySubject();
    const studyStats = this.economy.getTodayStudyStats();

    let totalClearedChapters = 0;
    let totalAllChapters = 0;
    const py = this.getActivePinyinSummary();
    const pyDone = (py.completedDrillIds || []).length;
    const pyTotal = py.totalDrills || 8;
    const chapterOverviews = {};

    for (const subj of enabledSubjects) {
      if (subj === 'pinyin') {
        totalClearedChapters += pyDone;
        totalAllChapters += pyTotal;
      } else {
        const ov = this.chapters.getSubjectOverview(activeGrade, subj);
        chapterOverviews[subj] = ov;
        totalClearedChapters += ov.completedCount;
        totalAllChapters += ov.totalChapters;
      }
    }

    // Render rich "目前学到哪了" textbook chapter progress cards inside the expandable Quest Popover!
    const popEl = document.getElementById('subject-popover');
    if (popEl) {
      const SUBJ_UI = {
        chinese: { icon: '🌳', name: '语文', cls: 'subj-chinese' },
        math:    { icon: '🧱', name: '数学', cls: 'subj-math' },
        english: { icon: '🗼', name: '英语', cls: 'subj-english' },
        science: { icon: '🔬', name: '科学', cls: 'subj-science' },
        pinyin:  { icon: '🔥', name: '拼音', cls: 'subj-pinyin' },
      };
      const rowsHtml = enabledSubjects.map((subj) => {
        const ui = SUBJ_UI[subj] || { icon: '📘', name: subj, cls: '' };
        let pct = 0;
        let done = false;
        let statusTxt = '';
        let lessonTitle = '';
        if (subj === 'pinyin') {
          const pyDraft = this.economy.getPinyinDraft(activeGrade);
          const frac = (pyDone + (pyDraft ? pyDraft.idx / Math.max(1, pyDraft.total) : 0)) / Math.max(1, pyTotal);
          pct = Math.min(100, Math.round(frac * 100));
          done = pyDone >= pyTotal;
          lessonTitle = pyDraft
            ? `${pyDraft.drillTitle}（做到第 ${pyDraft.idx}/${pyDraft.total} 字）`
            : (py.drills?.find((d) => !d.completed)?.title || '全部拼音组已通关');
          statusTxt = done
            ? `✅ ${pyTotal}/${pyTotal}组全通`
            : pyDraft
              ? `${pyDone}/${pyTotal}组 · ${pyDraft.idx}/${pyDraft.total}字`
              : `${pyDone}/${pyTotal} 组`;
        } else {
          const ov = chapterOverviews[subj];
          const ch = ov.activeChapter;
          done = ov.allCompleted;
          const activeFrac = done ? 0 : ov.activeProgressCurrent / Math.max(1, ov.activeProgressTotal);
          pct = Math.min(100, Math.round(((ov.completedCount + activeFrac) / Math.max(1, ov.totalChapters)) * 100));
          lessonTitle = done
            ? `全册 ${ov.totalChapters} 个单元已全部通关！`
            : `${ch?.unitTag || `第${ov.activeChapterNo}单元`} · ${ch?.title || ''}`;
          statusTxt = done
            ? `🏆 ${ov.totalChapters}/${ov.totalChapters}章全通`
            : ov.activeProgressCurrent > 0
              ? `已通${ov.completedCount}/${ov.totalChapters}章 · ${ov.activeProgressCurrent}/${ov.activeProgressTotal}题`
              : `已通 ${ov.completedCount}/${ov.totalChapters} 章`;
        }
        const mCnt = mistakeCounts[subj] || 0;
        return `
          <button class="subj-prog-card ${ui.cls} ${done ? 'is-done' : ''}" data-subj="${subj}">
            <div class="subj-prog-top">
              <strong>${ui.icon} ${ui.name}</strong>
              <span class="subj-prog-status">${statusTxt}</span>
            </div>
            <div class="subj-prog-lesson">${lessonTitle}</div>
            <div class="subj-prog-bar"><div class="subj-prog-fill" style="width:${pct}%;"></div></div>
            ${mCnt > 0 ? `<span class="subj-prog-err">📕 错题 ${mCnt}</span>` : ''}
          </button>`;
      }).join('');

      popEl.innerHTML = `
        <div class="pop-summary-bar">
          <span>📚 课本进度：已通关 <strong>${totalClearedChapters}/${totalAllChapters}</strong> 章 · 今日共答 <strong>${studyStats.dailyAnswered}</strong> 题 · 待攻克错题 <strong>${mistakeCounts.total}</strong> 道</span>
          <button class="action-btn secondary" id="pop-open-mistakes" style="min-height:32px;padding:4px 10px;font-size:12.5px;">📕 打开错题本</button>
        </div>
        <div class="pop-subj-grid">${rowsHtml}</div>
      `;
      popEl.querySelectorAll('[data-subj]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this._setQuestPopoverOpen(false);
          this.sound.playPop();
          this.openSubject(btn.dataset.subj);
        });
      });
      popEl.querySelector('#pop-open-mistakes')?.addEventListener('click', () => {
        this._setQuestPopoverOpen(false);
        this.sound.playPop();
        this.openModal('mistakes');
      });
    }

    // Update single unified Quest Progress Hub capsule!
    const nextRec = this._getNextRecommendedSubject();
    const qText = document.getElementById('quest-hub-text');
    if (qText) {
      const errSuffix = mistakeCounts.total > 0 ? ` · 错${mistakeCounts.total}` : '';
      qText.textContent = nextRec
        ? `📚 章节进度 ${totalClearedChapters}/${totalAllChapters} · 下一站：${nextRec.shortLabel}${errSuffix}`
        : `🏆 全册章节全部通关！${errSuffix}`;
    }

    // Separate Dock Badges cleanly: Mistakes on 📕 错题本, Capsules on 🏆 成长中心!
    const mkBadgeEl = document.getElementById('dock-mistake-badge');
    if (mkBadgeEl) {
      mkBadgeEl.textContent = String(mistakeCounts.total);
      mkBadgeEl.classList.toggle('hidden', mistakeCounts.total <= 0);
    }
    const badgeTotal = wallet.capsules || 0;
    const badgeEl = document.getElementById('dock-growth-badge');
    if (badgeEl) {
      badgeEl.textContent = String(badgeTotal);
      badgeEl.classList.toggle('hidden', badgeTotal <= 0);
    }

    this.worlds.island?.setActiveGrade?.(activeGrade, enabledSubjects);
    this.worlds.island?.updateProsperity(this.getProgressMap());
  }

  _getNextRecommendedSubject() {
    const LABEL_MAP = {
      chinese: { full: '语文·故事樱花树林', short: '语文' },
      math:    { full: '数学·云端积木工坊', short: '数学' },
      english: { full: '英语·阳光灯塔码头', short: '英语' },
      science: { full: '科学·奇趣科学营地', short: '科学' },
      pinyin:  { full: '拼音·符文熔炉', short: '拼音' },
    };
    const activeGrade = this.getActiveGrade();
    const enabledSubjects = this.getSubjectsForGrade(activeGrade);
    for (const subj of enabledSubjects) {
      if (subj === 'pinyin') {
        const py = this.getActivePinyinSummary();
        if ((py.completedDrillIds || []).length < (py.totalDrills || 8)) {
          return { id: 'pinyin', label: LABEL_MAP.pinyin.full, shortLabel: LABEL_MAP.pinyin.short };
        }
      } else {
        const ov = this.chapters.getSubjectOverview(activeGrade, subj);
        if (!ov.allCompleted) {
          const m = LABEL_MAP[subj] || { full: subj, short: subj };
          const tag = ov.activeChapter?.unitTag ? `${m.short}·${ov.activeChapter.unitTag}` : m.short;
          return { id: subj, label: m.full, shortLabel: tag };
        }
      }
    }
    return null;
  }

  _isStandaloneApp() {
    return (
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true
    );
  }

  _isTouchTabletOrMobile() {
    const ua = navigator.userAgent || '';
    return (
      /(iPad|iPhone|iPod|Android|HarmonyOS|Mobile|Tablet)/i.test(ua) ||
      (navigator.maxTouchPoints || 0) > 0
    );
  }

  _setupPwaInstall() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this._deferredInstallPrompt = e;
      this._updateInstallButtonVisibility();
    });
    window.addEventListener('appinstalled', () => {
      this._deferredInstallPrompt = null;
      this._updateInstallButtonVisibility();
      this.showCheerBanner('🎉 已装到桌面！下次点小黄鸭图标直接全屏开玩！', 3200);
    });
  }

  _updateInstallButtonVisibility() {
    const btn = document.getElementById('btn-install-app');
    if (!btn) return;
    const canShow =
      this.view === 'island' &&
      !this._isStandaloneApp() &&
      (Boolean(this._deferredInstallPrompt) || this._isTouchTabletOrMobile());
    btn.classList.toggle('hidden', !canShow);
  }

  async triggerInstallApp() {
    if (this._deferredInstallPrompt) {
      const promptEvent = this._deferredInstallPrompt;
      this._deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          this.showToast('📲 正在为你生成桌面小黄鸭图标...', 2400);
        }
      } catch (_e) {
        this.openModal('install');
      }
      this._updateInstallButtonVisibility();
      return;
    }
    this.openModal('install');
  }

  _registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') return;
    navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
  }

  async ensureWardrobe() {
    if (this.worlds.wardrobe) return this.worlds.wardrobe;
    if (!this._worldInitPromises.wardrobe) {
      this._worldInitPromises.wardrobe = (async () => {
        const w = new WardrobeStage(this.engine, this.assets, this.sound);
        await w.init(this.getActiveHeroId(), this.getEquippedGearIds());
        this.engine.worldRoot.add(w.group);
        this.worlds.wardrobe = w;
        return w;
      })();
    }
    return this._worldInitPromises.wardrobe;
  }

  async ensureMissionWorld() {
    if (this.worlds.mission) return this.worlds.mission;
    if (!this._worldInitPromises.mission) {
      this._worldInitPromises.mission = (async () => {
        const w = new SubjectStageWorld(this.engine, this.assets, this.sound);
        await w.init(this.getActiveHeroId(), this.getEquippedGearIds());
        this.engine.worldRoot.add(w.group);
        this.worlds.mission = w;
        return w;
      })();
    }
    return this._worldInitPromises.mission;
  }

  async ensureHouse() {
    if (this.worlds.house) return this.worlds.house;
    if (!this._worldInitPromises.house) {
      this._worldInitPromises.house = (async () => {
        const w = new CozyHouseWorld(this.engine, this.assets, this.sound, {
          getActiveGrade: () => this.getActiveGrade(),
          onAllyFact: (fact) => this.showToast(`💖 ${fact}`, 4800),
          onBlindBoxTap: (box) => this.showToast(`🎁 【${box.rarity || 'SSR'}】${box.alias}：「${box.quote || '已珍藏在小屋盲盒展示柜啦！'}」`, 3800),
          onLayoutChanged: (n, action) => {
            if (action === 'ally_blocked') this.showToast('🦆 小动物正站在这儿呢，换个空地板格子摆吧~', 2200);
            else if (action === 'oob') this.showToast('🧱 离墙壁太近啦，往屋里挪一格再摆哦~', 2000);
            else if (action === 'removed') this.showToast(`🧹 已收起家具（剩余 ${n} 件，点「撤销」可找回）`, 2200);
            else if (action === 'moved') this.showToast('✨ 家具已移到新位置并自动保存！', 2000);
            else if (action === 'placed') this.showToast(`🏠 家具摆好啦（共 ${n} 件）`, 1800);
            this._renderHouseDock();
          },
          onModeChanged: () => this._renderHouseDock(),
        });
        await w.init();
        await w.syncHeroGear(this.getActiveHeroId(), this.getEquippedGearIds());
        w.syncBlindBoxTrophies(this.getCollectedBlindBoxes());
        const activeThemeMeta = HOUSE_THEME_CATALOG.find((t) => t.id === this.economy.getWallet().activeTheme) || HOUSE_THEME_CATALOG[0];
        w.applyTheme(activeThemeMeta);
        this.engine.worldRoot.add(w.group);
        this.worlds.house = w;
        return w;
      })();
    }
    return this._worldInitPromises.house;
  }

  async switchView(nextView, opts = {}) {
    const seq = ++this._viewSwitchSeq;
    if (nextView === 'wardrobe' && !this.worlds.wardrobe) {
      this.showToast('🎒 正在打开换装台...', 1500);
      await this.ensureWardrobe();
    } else if (nextView === 'house' && !this.worlds.house) {
      this.showToast('🏠 正在整理温馨小屋...', 1800);
      await this.ensureHouse();
    } else if (nextView === 'mission' && !this.worlds.mission) {
      await this.ensureMissionWorld();
    }
    if (seq !== this._viewSwitchSeq) return;

    this.closeModal();
    this.closePhotoDrone();
    this.tryOnOverrides = {};
    this._houseResetArmed = false;
    clearTimeout(this._houseResetTimer);
    for (const w of Object.values(this.worlds)) {
      w?.deactivate?.();
    }
    document.body.classList.remove('view-island', 'view-mission', 'view-wardrobe', 'view-house');
    document.body.classList.add(`view-${nextView}`);

    document.getElementById('wardrobe-panel')?.classList.add('hidden');
    document.getElementById('wardrobe-stage-bar')?.classList.add('hidden');
    const mp = document.getElementById('mission-panel');
    mp?.classList.add('hidden');
    mp?.classList.remove('pinyin-compact');
    document.getElementById('house-panel')?.classList.add('hidden');
    document.getElementById('landmark-labels')?.classList.toggle('hidden', nextView !== 'island');

    // Focus-mode HUD: hide controls that don't belong to the current screen!
    document.getElementById('quest-hub-wrap')?.classList.toggle('hidden', nextView !== 'island');
    this._setQuestPopoverOpen(false);
    document.getElementById('bottom-dock')?.classList.toggle('hidden', nextView !== 'island');
    document.getElementById('btn-grade-switch')?.classList.toggle('hidden', nextView !== 'island');
    document.getElementById('btn-climate')?.classList.toggle('hidden', nextView !== 'island');
    document.getElementById('btn-hero-quick')?.classList.toggle('hidden', nextView === 'mission' || nextView === 'wardrobe');

    this.view = nextView;
    this._updateInstallButtonVisibility();
    document.querySelectorAll('.dock-btn[data-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === nextView);
    });

    if (nextView === 'island') {
      this.worlds.island.activate();
      this.refreshHud();
      if (this.eyeRestPending) this.flushDeferredEyeRest();
    } else if (nextView === 'wardrobe') {
      const heroId = this.getActiveHeroId();
      const gearIds = this.getEquippedGearIds();
      this._wardrobeTab = resolveHqSkin(heroId, gearIds) ? 'hq' : 'modular';
      this._wardrobeAngle = 'iso';
      this._wardrobePose = 'Idle';
      this._wardrobePresetsOpen = false;
      this.worlds.wardrobe.activate();
      this.worlds.wardrobe.showHero(heroId, gearIds);
      this._renderWardrobePanel();
    } else if (nextView === 'house') {
      this._houseDockCollapsed = false;
      this._houseDockTab = opts?.focusBoxId ? 'trophies' : 'furniture';
      this._housePreviewTheme = null;
      this.worlds.house.activate();
      const activeThemeMeta = HOUSE_THEME_CATALOG.find((t) => t.id === this.economy.getWallet().activeTheme) || HOUSE_THEME_CATALOG[0];
      this.worlds.house.applyTheme(activeThemeMeta);
      this.worlds.house.syncHeroGear(this.getActiveHeroId(), this.getEquippedGearIds());
      const collectedBoxes = this.getCollectedBlindBoxes();
      this.worlds.house.syncBlindBoxTrophies(collectedBoxes);
      if (opts?.focusBoxId) {
        this.worlds.house.focusOnBlindBoxShowcase(opts.focusBoxId);
        const targetBox = collectedBoxes.find((b) => b.id === opts.focusBoxId) || collectedBoxes[0];
        if (targetBox) {
          this.showToast(`✨ 你的「${targetBox.alias}」已陈列在右后墙的金色盲盒展示柜上，点它还能互动哦！`, 3800);
        }
      }
      this._renderHouseDock();
    }
  }

  async openSubject(subj) {
    await this.missionCtrl.openSubject(subj);
  }

  _skipDemo() {
    this.missionCtrl.skipDemo();
  }

  openModal(type) {
    this.modalsCtrl.open(type);
  }

  closeModal() {
    this.modalsCtrl.close();
  }

  _updateLandmarkLabels() {
    const container = document.getElementById('landmark-labels');
    if (!container || !this.worlds.island) return;
    const projected = this.worlds.island.getProjectedLandmarks();
    const lmKeys = projected.map((l) => l.id).join(',');

    if (container.dataset.lmKeys !== lmKeys || container.children.length !== projected.length) {
      container.dataset.lmKeys = lmKeys;
      container.innerHTML = '';
      for (const lm of projected) {
        const btn = document.createElement('button');
        btn.className = 'lm-tag';
        btn.style.setProperty('--lm-color', lm.color);
        btn.dataset.lm = lm.id;
        btn.innerHTML = `<span class="lm-dot"></span><span>${lm.subjectLabel} · ${lm.title}</span>`;
        btn.addEventListener('click', () => {
          this.sound.playPop();
          this.worlds.island.walkToLandmark(lm.id, true);
        });
        container.appendChild(btn);
      }
    }

    const activeGrade = this.getActiveGrade();
    const rec = this._getNextRecommendedSubject();
    const py = this.getActivePinyinSummary();
    const pyDraft = this.economy.getPinyinDraft(activeGrade);
    const mistakeCounts = this.getMistakeCountsBySubject();
    const progInfo = {
      pinyin: {
        isPinyin: true,
        cur: (py.completedDrillIds || []).length,
        tot: py.totalDrills || 8,
        draft: pyDraft,
      },
    };
    for (const subj of ['chinese', 'math', 'english', 'science']) {
      const ov = this.chapters.getSubjectOverview(activeGrade, subj);
      progInfo[subj] = {
        isPinyin: false,
        clearedChapters: ov.completedCount,
        totalChapters: ov.totalChapters,
        allCompleted: ov.allCompleted,
        chapterNo: ov.activeChapterNo,
        unitTag: ov.activeChapter?.unitTag || `第${ov.activeChapterNo}章`,
        cur: ov.activeProgressCurrent,
        tot: ov.activeProgressTotal,
      };
    }

    const hudBottom = document.getElementById('top-hud')?.getBoundingClientRect().bottom || 80;
    const minY = Math.max(114, Math.ceil(hudBottom + 54));
    const maxY = window.innerHeight - 110;
    const placed = [];
    for (const lm of projected) {
      const el = container.querySelector(`[data-lm="${lm.id}"]`);
      if (!el) continue;
      const info = progInfo[lm.id] || { isPinyin: false, clearedChapters: 0, totalChapters: 4, cur: 0, tot: 5, chapterNo: 1 };
      let pct = 0;
      let isDone = false;
      let isInProg = false;
      let progBadge = '';

      if (info.isPinyin) {
        const draftFrac = info.draft ? info.draft.idx / Math.max(1, info.draft.total) : 0;
        pct = Math.min(100, Math.round(((info.cur + draftFrac) / Math.max(1, info.tot)) * 100));
        isDone = info.cur >= info.tot;
        isInProg = (info.cur > 0 || Boolean(info.draft)) && !isDone;
        progBadge = isDone
          ? `<small class="lm-prog done">🏆 ${info.tot}/${info.tot}组</small>`
          : info.draft
            ? `<small class="lm-prog active">▶ ${info.cur}/${info.tot}组 · ${info.draft.idx}/${info.draft.total}字</small>`
            : isInProg
              ? `<small class="lm-prog active">▶ ${info.cur}/${info.tot}组</small>`
              : `<small class="lm-prog">${info.cur}/${info.tot}组</small>`;
      } else {
        const activeFrac = info.allCompleted ? 0 : info.cur / Math.max(1, info.tot);
        pct = Math.min(100, Math.round(((info.clearedChapters + activeFrac) / Math.max(1, info.totalChapters)) * 100));
        isDone = Boolean(info.allCompleted);
        isInProg = !isDone && (info.clearedChapters > 0 || info.cur > 0);
        progBadge = isDone
          ? `<small class="lm-prog done">🏆 ${info.totalChapters}/${info.totalChapters}章</small>`
          : info.cur > 0
            ? `<small class="lm-prog active">▶ ${info.unitTag} ${info.cur}/${info.tot}</small>`
            : info.clearedChapters > 0
              ? `<small class="lm-prog active">已通${info.clearedChapters}/${info.totalChapters}章 · ${info.unitTag}</small>`
              : `<small class="lm-prog">${info.unitTag} 0/${info.tot}</small>`;
      }

      const isRec = !isDone && rec && rec.id === lm.id;
      const mCnt = mistakeCounts[lm.id] || 0;

      el.classList.toggle('recommended', Boolean(isRec));
      el.classList.toggle('completed', isDone);
      el.classList.toggle('in-progress', isInProg);
      const errBadge = mCnt > 0 ? `<span class="lm-err-pill">错${mCnt}</span>` : '';
      const recBadge = isRec ? '<span class="lm-rec-pill">⭐推荐</span>' : '';
      const barHtml = `<span class="lm-bar-track"><span class="lm-bar-fill" style="width:${pct}%;"></span></span>`;
      const desiredHtml = `<span class="lm-row"><span class="lm-dot"></span><span>${lm.subjectLabel} · ${lm.title}</span>${progBadge}${errBadge}${recBadge}</span>${barHtml}`;
      if (el.innerHTML !== desiredHtml) el.innerHTML = desiredHtml;
      const halfW = (el.offsetWidth || 190) * 0.5;
      const halfH = (el.offsetHeight || 38) * 0.5;
      const minX = 14 + halfW;
      const maxX = Math.max(minX, window.innerWidth - 14 - halfW);
      placed.push({
        el,
        halfW,
        halfH,
        minX,
        maxX,
        cx: Math.max(minX, Math.min(maxX, lm.sx)),
        cy: Math.max(minY, Math.min(maxY, lm.sy)),
      });
    }

    // 2D de-overlap pass (horizontal push + gentle vertical stagger if row is still tight on narrow viewports!)
    placed.sort((a, b) => a.cx - b.cx);
    const gap = 14;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        if (Math.abs(a.cy - b.cy) >= a.halfH + b.halfH + 8) continue;
        const needDist = a.halfW + b.halfW + gap;
        const curDist = b.cx - a.cx;
        if (curDist < needDist) {
          const push = (needDist - curDist) * 0.5;
          a.cx = Math.max(a.minX, a.cx - push);
          b.cx = Math.min(b.maxX, a.cx + needDist);
        }
      }
    }
    // Right-to-left clamp pass in case the rightmost tag hit maxX; if still cramped, stagger middle vertically!
    for (let i = placed.length - 1; i >= 0; i--) {
      for (let j = i - 1; j >= 0; j--) {
        const b = placed[i];
        const a = placed[j];
        if (Math.abs(a.cy - b.cy) >= a.halfH + b.halfH + 8) continue;
        const needDist = a.halfW + b.halfW + gap;
        if (b.cx - a.cx < needDist) {
          const shifted = Math.max(a.minX, b.cx - needDist);
          a.cx = shifted;
          if (b.cx - a.cx < needDist - 2) {
            b.cy = Math.min(maxY, b.cy + a.halfH + b.halfH + 10);
          }
        }
      }
    }

    for (const item of placed) {
      item.el.style.left = `${item.cx.toFixed(1)}px`;
      item.el.style.top = `${item.cy.toFixed(1)}px`;
    }
  }

  async _syncAllHeroModels() {
    const hid = this.getActiveHeroId();
    const gids = this.getEquippedGearIds();
    await Promise.all([
      this.worlds.island?.setHero(hid, gids),
      this.worlds.wardrobe?.showHero(hid, this.getEquippedGearIds(true)),
      this.worlds.mission?.setHero(hid, gids),
    ]);
  }

  async _syncAllHeroGear() {
    const gids = this.getEquippedGearIds();
    await Promise.all([
      this.worlds.island?.updateHeroGear(gids),
      this.worlds.wardrobe?.updateGear(this.getEquippedGearIds(true)),
      this.worlds.mission?.updateHeroGear(gids),
    ]);
  }

  _renderWardrobePanel() {
    const panel = document.getElementById('wardrobe-panel');
    if (!panel) return;
    panel.classList.remove('hidden');

    const wallet = this.economy.getWallet();
    const activeHero = this.getActiveHeroId();
    const activeSlots = this.getEffectiveSlotMap(true);
    const ownedSlots = this.getEffectiveSlotMap(false);
    const tryOnCount = Object.keys(this.tryOnOverrides || {}).length;
    const coreCatalog = this.store.getGearCatalog().map((g) => {
      const ov = TACTICAL_DISPLAY_OVERRIDES[g.id] || {};
      const isMilestone = Boolean(ov.milestoneLock);
      const unlocked = isMilestone ? this.v3UnlockedIds.has(g.id) : (Boolean(g.unlocked) || this.v3UnlockedIds.has(g.id));
      const coinCost = GEAR_COIN_PRICES[g.id] ?? 12;
      return {
        ...g,
        icon: ov.icon || { head: '🛡️', eyes: '🥽', back: '🎒', blaster: '🔫' }[g.slot] || '✨',
        name: ov.name || g.name,
        description: ov.description || g.description,
        tier: ov.tier ?? 1,
        tierLabel: ov.tierLabel || '战士装备',
        costCoins: coinCost,
        unlocked,
        isMilestone: true,
        isCore: !isMilestone,
      };
    });
    const extraCatalog = V3_EXTRA_GEAR_CATALOG.map((g) => ({
      ...g,
      costCoins: GEAR_COIN_PRICES[g.id] ?? 16,
      unlocked: g.unlockedByDefault || this.v3UnlockedIds.has(g.id),
      isMilestone: !g.unlockedByDefault,
      isCore: false,
    }));
    const allGear = [...coreCatalog, ...extraCatalog];
    const byId = new Map(allGear.map((g) => [g.id, g]));

    // 2K PBR 60k-Tri Sculpted Blind-Box Whole-Figure Skins for Active Hero (5 Duck / 4 Capybara)!
    const heroHqSkins = HQ_SKIN_CATALOG
      .filter((s) => s.hero === activeHero)
      .map((s) => ({
        ...s,
        costCoins: HQ_SKIN_COIN_PRICES[s.id] ?? 30,
        unlocked: s.unlockedByDefault || this.v3UnlockedIds.has(s.id),
      }));
    const hqById = new Map(HQ_SKIN_CATALOG.map((s) => [s.id, { ...s, costCoins: HQ_SKIN_COIN_PRICES[s.id] ?? 30 }]));
    const activeGearIdsNow = this.getEquippedGearIds(true);
    const activeHqNow = resolveHqSkin(activeHero, activeGearIdsNow);
    const isModularMode = !activeHqNow;

    // Progression Rank & Next Unlock Target (across HQ Skins + Modular Gear!)
    const ownedSoldierCount =
      heroHqSkins.filter((s) => s.tier > 0 && s.unlocked).length +
      allGear.filter((g) => g.tier > 0 && g.unlocked).length;
    const totalSoldierCount =
      heroHqSkins.filter((s) => s.tier > 0).length +
      allGear.filter((g) => g.tier > 0).length;
    const rankTitle =
      ownedSoldierCount >= 10
        ? '🔭 传奇赤铜特工'
        : ownedSoldierCount >= 6
          ? '🧡 岩橙重盾卫士'
          : ownedSoldierCount >= 3
            ? '🌿 苔绿侦察尖兵'
            : ownedSoldierCount >= 1
              ? '🛡️ 青灰巡防新兵'
              : '🌱 见习小特工';

    const nextLocked = [
      ...heroHqSkins.filter((s) => !s.unlocked).map((s) => ({ ...s, isHq: true })),
      ...allGear.filter((g) => !g.unlocked),
    ].sort((a, b) => a.costCoins - b.costCoins || a.tier - b.tier)[0];
    const nextPct = nextLocked
      ? Math.min(100, Math.round(((wallet.coins || 0) / Math.max(1, nextLocked.costCoins)) * 100))
      : 100;
    const needC = nextLocked ? Math.max(0, nextLocked.costCoins - (wallet.coins || 0)) : 0;
    const nextReady = Boolean(nextLocked && needC === 0);

    // Determine currently active squad preset highlight
    const activeIds = Object.values(activeSlots).filter(Boolean);
    const hasSoldierNow = activeIds.some((id) => id !== 'head_flower_halo');
    const activeSquad = !hasSoldierNow
      ? 'casual'
      : activeSlots.head === 'head_classic_charcoal'
        ? 'classic_duck'
        : activeSlots.head === 'head_classic_olive'
          ? 'classic_capy'
          : activeSlots.head === 'head_courier_cap'
            ? 'classic_courier'
            : activeSlots.head === 'head_khaki_explorer'
              ? 'classic_penguin'
              : activeSlots.head === 'head_explorer_helmet'
                ? 'patrol'
                : activeSlots.head === 'head_crown'
                  ? 'rock'
                  : activeSlots.head === 'head_sun_cap'
                    ? 'moss'
                    : activeSlots.head === 'head_wizard_hat'
                      ? 'copper'
                      : '';

    // 5-Slot Live Loadout Summary (ALWAYS visible at top — zero guessing what is worn vs try-on!)
    const SLOT_LABELS = [
      { key: 'head', label: '头饰' },
      { key: 'eyes', label: '护目' },
      { key: 'back', label: '背包' },
      { key: 'blaster', label: '右手' },
      { key: 'shield', label: '左手' },
    ];
    const equippedChips = SLOT_LABELS.map(({ key, label }) => {
      const tryId = this.tryOnOverrides?.[key];
      const ownId = ownedSlots[key];
      const gid = tryId || ownId;
      const item = gid ? byId.get(gid) : null;
      if (!item) return '';
      const isTry = Boolean(tryId);
      return `
        <span class="loadout-chip ${isTry ? 'tryon' : 'owned'}">
          <span>${isTry ? '👀' : '✅'} ${label}·${item.name.slice(0, 6)}</span>
          <button class="loadout-x" title="${isTry ? '取消试穿' : '卸下'}" data-clear-slot="${key}" data-clear-try="${isTry ? '1' : '0'}">×</button>
        </span>`;
    }).filter(Boolean).join('');
    const loadoutHtml = activeHqNow
      ? `<span class="loadout-chip ${this.tryOnOverrides?.skin ? 'tryon' : 'owned'}">
           <span>${this.tryOnOverrides?.skin ? '👀 试穿整套' : '✨ 当前造型'} · ${activeHqNow.name}</span>
           ${this.tryOnOverrides?.skin ? `<button class="loadout-x" title="取消试穿" data-clear-slot="skin" data-clear-try="1">×</button>` : ''}
         </span>`
      : equippedChips ||
        `<span class="loadout-chip owned">👕 休闲卫衣（自由混搭模式）</span>`;

    // Clearly separate OWNED (equipped sorted first!) vs LOCKED (sorted cleanly by Tier 1 -> Tier 4!)
    const ownedGear = allGear
      .filter((g) => g.unlocked)
      .sort((a, b) => {
        const aOn = ownedSlots[a.slot] === a.id && !this.tryOnOverrides?.[a.slot] ? 0 : 1;
        const bOn = ownedSlots[b.slot] === b.id && !this.tryOnOverrides?.[b.slot] ? 0 : 1;
        return aOn - bOn || a.tier - b.tier;
      });
    const lockedGear = allGear
      .filter((g) => !g.unlocked)
      .sort((a, b) => {
        const aTry = this.tryOnOverrides?.[a.slot] === a.id ? 0 : 1;
        const bTry = this.tryOnOverrides?.[b.slot] === b.id ? 0 : 1;
        return aTry - bTry || a.tier - b.tier || a.costStars - b.costStars;
      });

    const renderGearCard = (g) => {
      const isTrying = this.tryOnOverrides?.[g.slot] === g.id;
      const isOwnedEq = !isTrying && ownedSlots[g.slot] === g.id;
      const unlocked = g.unlocked;
      const canBuy = (wallet.coins || 0) >= g.costCoins;
      const badgeHtml = isTrying
        ? '<span class="gear-badge tryon-on">👀 试穿中</span>'
        : isOwnedEq
          ? '<span class="gear-badge owned-on">✅ 穿戴中</span>'
          : !unlocked
            ? `<span class="gear-badge lock-tag">${g.tierLabel}</span>`
            : `<span class="gear-badge lock-tag" style="background:#d9f2e4;color:#146c43;">${g.tierLabel}</span>`;
      return `
        <div class="gear-card ${isTrying ? 'tryon' : isOwnedEq ? 'equipped' : !unlocked ? 'locked' : ''}">
          <div class="gear-info">
            <strong>${g.icon} ${g.name}${badgeHtml}</strong>
            <small>${g.description}</small>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            ${
              unlocked
                ? `<button class="action-btn ${isOwnedEq ? 'secondary' : ''}" data-equip="${g.id}" data-slot="${g.slot}" data-core="${g.isCore ? '1' : '0'}">${isOwnedEq ? '卸下' : '穿戴'}</button>`
                : `<button class="action-btn ${isTrying ? 'orange-mega' : 'secondary'}" style="${isTrying ? 'font-size:13px;padding:8px 10px;' : 'padding:8px 10px;font-size:14px;'}" data-tryon="${g.id}" data-slot="${g.slot}">${isTrying ? '✖️ 取消' : '👀 试穿'}</button>
                   <button class="action-btn gold" style="padding:8px 10px;font-size:14px;" data-unlock="${g.id}" ${canBuy ? '' : 'disabled'} title="${canBuy ? `消耗 🧱${g.costCoins} 积木币永久解锁` : `还差 🧱${g.costCoins - (wallet.coins || 0)} 积木币`}">${canBuy ? '🔓 兑换' : '🔒'} 🧱${g.costCoins}</button>`
            }
          </div>
        </div>
      `;
    };

    const SQUAD_PRESETS = {
      casual:          { label: '👕 见习休闲初始装', slots: { head: '__NONE__', eyes: '__NONE__', back: '__NONE__', blaster: '__NONE__', shield: '__NONE__' } },
      classic_duck:    { label: '🦆 经典炭黑特工装', slots: { head: 'head_classic_charcoal', eyes: '__NONE__', back: 'back_classic_tactical', blaster: 'blaster_classic_foam', shield: '__NONE__' } },
      classic_capy:    { label: '🦫 经典橄榄士兵装', slots: { head: 'head_classic_olive', eyes: '__NONE__', back: '__NONE__', blaster: 'blaster_classic_foam', shield: '__NONE__' } },
      classic_courier: { label: '🕊️ 经典邮差星星装', slots: { head: 'head_courier_cap', eyes: '__NONE__', back: '__NONE__', blaster: '__NONE__', shield: '__NONE__' } },
      classic_penguin: { label: '🐧 经典卡其探险装', slots: { head: 'head_khaki_explorer', eyes: '__NONE__', back: 'back_classic_tactical', blaster: '__NONE__', shield: '__NONE__' } },
      patrol:          { label: '🛡️ 01 青灰巡防兵', slots: { head: 'head_explorer_helmet', eyes: '__NONE__', back: '__NONE__', blaster: 'blaster_color_toy', shield: '__NONE__' } },
      moss:            { label: '🌿 03 苔绿侦察兵', slots: { head: 'head_sun_cap', eyes: '__NONE__', back: 'back_brick_pack', blaster: 'blaster_recon_rifle', shield: '__NONE__' } },
      rock:            { label: '🧡 02 岩橙重盾兵', slots: { head: 'head_crown', eyes: 'eyes_orange_goggles', back: '__NONE__', blaster: 'blaster_orange_pistol', shield: 'shield_rock_orange' } },
      copper:          { label: '🔭 04 赤铜支援兵', slots: { head: 'head_wizard_hat', eyes: '__NONE__', back: 'back_angel_wings', blaster: 'blaster_magic_wand', shield: '__NONE__' } },
    };
    const isSquadOwned = (key) => {
      if (key === 'casual') return true;
      const slots = SQUAD_PRESETS[key].slots;
      return Object.values(slots)
        .filter((gid) => gid && gid !== '__NONE__')
        .every((gid) => byId.get(gid)?.unlocked);
    };

    const wbTab = this._wardrobeTab || (activeHqNow ? 'hq' : 'modular');
    this._wardrobeTab = wbTab;
    this._renderWardrobeStageBar();

    panel.innerHTML = `
      <h2 class="panel-title">
        <span>🎒 换装台</span>
        <button class="action-btn secondary" id="wb-back">🏝️ 回生态岛</button>
      </h2>
      <div class="btn-row">
        <button class="chip-btn ${activeHero === 'duck' ? 'active' : ''}" data-hero="duck">🦆 战术小黄鸭</button>
        <button class="chip-btn ${activeHero === 'capybara' ? 'active' : ''}" data-hero="capybara">🦫 佛系卡皮巴拉</button>
      </div>
      <div class="prog-card">
        <div class="prog-head">
          <span>🎖️ 装备收集（${ownedSoldierCount}/${totalSoldierCount}）</span>
          <span class="prog-rank">${rankTitle}</span>
        </div>
        ${
          nextLocked
            ? `<div style="font-size:13px;font-weight:900;color:#6e3600;">
                 🎯 下一个目标：${nextLocked.icon} ${nextLocked.name}（需 🧱${nextLocked.costCoins} 积木币）
               </div>
               <div class="prog-track"><div class="prog-fill" style="width:${nextPct}%;"></div></div>
               <div class="prog-foot">
                 <span>${nextReady ? '🎉 积木币已够，点右侧直接兑换！' : `现有 🧱${wallet.coins} · 还差 🧱${needC}`}</span>
                 <button class="action-btn ${nextReady ? 'gold' : ''}" id="wb-go-earn" style="min-height:34px;padding:4px 12px;font-size:13px;">${nextReady ? '🔓 立刻兑换' : '🚀 去闯关赚币'}</button>
               </div>`
            : `<div style="font-size:13px;font-weight:900;color:#146c43;">🏆 太棒啦！全部造型与装备都已经集齐解锁！</div>`
        }
      </div>
      ${
        tryOnCount > 0
          ? `<div class="tryon-banner" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
               <span>👀 正在免费试穿（离开换装台会自动还原）</span>
               <button class="action-btn secondary" id="wb-cancel-all-tryon" style="min-height:34px;padding:4px 12px;font-size:13px;">✖️ 取消试穿</button>
             </div>`
          : ''
      }
      <div class="loadout-box">
        <div class="section-label" style="margin-bottom:6px;">👕 当前穿搭</div>
        <div class="loadout-grid">${loadoutHtml}</div>
      </div>

      <div class="btn-row wb-mode-tabs">
        <button class="chip-btn ${wbTab === 'hq' ? 'active' : ''}" data-wb-tab="hq">✨ 整套造型 (${heroHqSkins.length})</button>
        <button class="chip-btn ${wbTab === 'modular' ? 'active' : ''}" data-wb-tab="modular">🧩 自由混搭 (${allGear.length})</button>
      </div>

      ${
        wbTab === 'hq'
          ? `<div>
               <div class="section-label">✨ 整套收藏造型（可免费试穿，闯关攒星解锁）</div>
               <div class="gear-list">
                 ${heroHqSkins
                   .map((s) => {
                     const isTrying = this.tryOnOverrides?.skin === s.id;
                     const isWearing = !isTrying && activeHqNow?.id === s.id;
                     const canUnlock = (wallet.coins || 0) >= s.costCoins;
                     const badge = isTrying
                       ? '<span class="gear-badge tryon-on">👀 试穿中</span>'
                       : isWearing
                         ? '<span class="gear-badge owned-on">✅ 穿戴中</span>'
                         : `<span class="gear-badge lock-tag" style="${s.unlocked ? 'background:#d9f2e4;color:#146c43;' : ''}">${s.tierLabel}</span>`;
                     return `
                       <div class="gear-card ${isTrying ? 'tryon' : isWearing ? 'equipped' : !s.unlocked ? 'locked' : ''}">
                         <div class="gear-info">
                           <strong>${s.icon} ${s.name}${badge}</strong>
                           <small>${s.description}</small>
                         </div>
                         <div style="display:flex;gap:6px;flex-shrink:0;">
                           ${
                             s.unlocked
                               ? `<button class="action-btn ${isWearing ? 'secondary' : ''}" data-hq-equip="${s.id}" ${isWearing ? 'disabled' : ''}>${isWearing ? '已穿戴' : '穿戴'}</button>`
                               : `<button class="action-btn ${isTrying ? 'orange-mega' : 'secondary'}" style="padding:8px 10px;font-size:13px;" data-hq-tryon="${s.id}">${isTrying ? '✖️ 取消' : '👀 试穿'}</button>
                                  <button class="action-btn gold" style="padding:8px 10px;font-size:13px;" data-hq-unlock="${s.id}" ${canUnlock ? '' : 'disabled'}>${canUnlock ? '🔓 兑换' : '🔒'} 🧱${s.costCoins}</button>`
                           }
                         </div>
                       </div>`;
                   })
                   .join('')}
               </div>
             </div>`
          : `<div>
               <div class="btn-row" style="margin-bottom:8px;">
                 <button class="chip-btn ${isModularMode && activeSquad === 'casual' ? 'active' : ''}" data-squad="casual">👕 休闲卫衣</button>
                 <button class="chip-btn ${this._wardrobePresetsOpen ? 'active' : ''}" id="wb-presets-toggle" aria-expanded="${this._wardrobePresetsOpen ? 'true' : 'false'}">⚡ 套装预设 ${this._wardrobePresetsOpen ? '▴' : '▾'}</button>
               </div>
               ${
                 this._wardrobePresetsOpen
                   ? `<div class="btn-row" style="margin-bottom:10px;">
                        ${Object.entries(SQUAD_PRESETS)
                          .filter(([k]) => k !== 'casual')
                          .map(([k, p]) => `<button class="chip-btn ${isModularMode && activeSquad === k ? 'active' : ''}" style="min-width:140px;min-height:42px;font-size:14px;" data-squad="${k}">${p.label}${isSquadOwned(k) ? '' : ' (试穿)'}</button>`)
                          .join('')}
                      </div>`
                   : ''
               }
               <div class="gear-group-head owned">
                 <span>✅ 已拥有配件（${ownedGear.length} 件）</span>
                 <span>点击穿戴/卸下</span>
               </div>
               <div class="gear-list">${ownedGear.map(renderGearCard).join('')}</div>
               ${
                 lockedGear.length > 0
                   ? `<div class="gear-group-head locked">
                        <span>🔒 更多配件（可先免费试穿）</span>
                        <span>现有 🧱${wallet.coins} 积木币</span>
                      </div>
                      <div class="gear-list">${lockedGear.map(renderGearCard).join('')}</div>`
                   : ''
               }
             </div>`
      }
    `;

    panel.querySelector('#wb-back')?.addEventListener('click', () => this.switchView('island'));
    panel.querySelectorAll('[data-wb-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this._wardrobeTab = b.dataset.wbTab;
        this.sound.playPop();
        this._renderWardrobePanel();
      });
    });
    panel.querySelector('#wb-presets-toggle')?.addEventListener('click', () => {
      this._wardrobePresetsOpen = !this._wardrobePresetsOpen;
      this.sound.playPop();
      this._renderWardrobePanel();
    });
    panel.querySelector('#wb-go-earn')?.addEventListener('click', async () => {
      if (nextReady && nextLocked) {
        const sel = nextLocked.isHq ? `[data-hq-unlock="${nextLocked.id}"]` : `[data-unlock="${nextLocked.id}"]`;
        panel.querySelector(sel)?.click();
        return;
      }
      const nextSubj = this._getNextRecommendedSubject();
      if (nextSubj) await this.openSubject(nextSubj.id);
      else this.switchView('island');
    });
    // 2K HQ Blind-Box Whole-Figure Skin handlers (Equip / Free Try-On / Unlock!)
    panel.querySelectorAll('[data-hq-equip]').forEach((b) => {
      b.addEventListener('click', async () => {
        const sid = b.dataset.hqEquip;
        this.tryOnOverrides = {};
        this.v3ExtraSlots = { skin: sid, head: '__NONE__', eyes: '__NONE__', back: '__NONE__', blaster: '__NONE__', shield: '__NONE__' };
        this._saveExtraSlots();
        await this._syncAllHeroGear();
        this._renderWardrobePanel();
        const s = hqById.get(sid);
        this.showToast(`✨ 已穿戴 2K 高精盲盒原模「${s?.name || sid}」！`);
      });
    });
    panel.querySelectorAll('[data-hq-tryon]').forEach((b) => {
      b.addEventListener('click', async () => {
        const sid = b.dataset.hqTryon;
        if (this.tryOnOverrides?.skin === sid) {
          delete this.tryOnOverrides.skin;
          await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
          this._renderWardrobePanel();
          this.showToast('✖️ 已取消试穿，恢复当前穿戴造型！');
          return;
        }
        this.tryOnOverrides = { skin: sid };
        await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
        this._renderWardrobePanel();
        const s = hqById.get(sid);
        this.showToast(`👀 正在 360° 试穿 2K 高精盲盒原模「${s?.name || sid}」！`);
      });
    });
    panel.querySelectorAll('[data-hq-unlock]').forEach((b) => {
      b.addEventListener('click', async () => {
        const sid = b.dataset.hqUnlock;
        const s = hqById.get(sid);
        if (!s) return;
        const pay = this.economy.spendCoins(s.costCoins);
        if (!pay.ok) {
          this.sound.playSoftHint();
          this.showToast(`🧱 还差 ${pay.needed} 枚积木币才能兑换「${s.name}」哦！`);
          return;
        }
        this.v3UnlockedIds.add(sid);
        this._saveV3Unlocks();
        this.tryOnOverrides = {};
        this.v3ExtraSlots = { skin: sid, head: '__NONE__', eyes: '__NONE__', back: '__NONE__', blaster: '__NONE__', shield: '__NONE__' };
        this._saveExtraSlots();
        await this._syncAllHeroGear();
        this.sound.playSuccess();
        this.refreshHud();
        this._renderWardrobePanel();
        this.showCheerBanner(`🎉 消耗 🧱${s.costCoins} 兑换整套造型：${s.icon} ${s.name}！`);
      });
    });
    panel.querySelector('#wb-cancel-all-tryon')?.addEventListener('click', async () => {
      this.tryOnOverrides = {};
      await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
      this._renderWardrobePanel();
      this.showToast('✖️ 已取消全部试穿，恢复当前已拥有穿搭！');
    });
    panel.querySelectorAll('[data-clear-slot]').forEach((b) => {
      b.addEventListener('click', async () => {
        const slot = b.dataset.clearSlot;
        const isTry = b.dataset.clearTry === '1';
        if (isTry) {
          delete this.tryOnOverrides[slot];
          await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
          this.showToast('✖️ 已取消该件试穿装备！');
        } else {
          this.v3ExtraSlots[slot] = '__NONE__';
          this._saveExtraSlots();
          await this._syncAllHeroGear();
          this.showToast('👕 已卸下该槽位装备！');
        }
        this._renderWardrobePanel();
      });
    });
    panel.querySelectorAll('[data-squad]').forEach((b) => {
      b.addEventListener('click', async () => {
        const key = b.dataset.squad;
        const preset = SQUAD_PRESETS[key];
        if (!preset) return;
        this.tryOnOverrides = {};
        if (key === 'casual') {
          this.v3ExtraSlots = { skin: 'mode_modular_casual', head: '__NONE__', eyes: '__NONE__', back: '__NONE__', blaster: '__NONE__', shield: '__NONE__' };
          this._saveExtraSlots();
          await this._syncAllHeroGear();
          this._renderWardrobePanel();
          this.showToast('👕 已切到「见习休闲卫衣 + 自由拆装模式」，可任意混搭 19 件独立配件！');
          return;
        }
        this.v3ExtraSlots.skin = 'mode_modular_casual';
        let triedCount = 0;
        for (const [slot, gid] of Object.entries(preset.slots)) {
          const item = byId.get(gid);
          if (gid === '__NONE__') {
            this.v3ExtraSlots[slot] = '__NONE__';
          } else if (item && item.unlocked) {
            if (item.isCore) {
              delete this.v3ExtraSlots[slot];
              this.store.equipGear(gid);
            } else {
              this.v3ExtraSlots[slot] = gid;
            }
          } else {
            this.tryOnOverrides[slot] = gid;
            triedCount += 1;
          }
        }
        this._saveExtraSlots();
        await this._syncAllHeroGear();
        this._renderWardrobePanel();
        this.showToast(
          triedCount > 0
            ? `👀 正在免费试穿「${preset.label}」全套！闯关攒星即可一步步永久解锁~`
            : `✨ 已穿戴「${preset.label}」全套战士装备！`
        );
      });
    });
    panel.querySelectorAll('[data-hero]').forEach((b) => {
      b.addEventListener('click', async () => {
        this.tryOnOverrides = {};
        this.store.setActiveCharacter(b.dataset.hero);
        await this._syncAllHeroModels();
        this.worlds.wardrobe.playPose('Cheer');
        this._wardrobePose = 'Cheer';
        this.refreshHud();
        this._renderWardrobePanel();
        this.showToast(`已切换主角：${b.dataset.hero === 'capybara' ? '🦫 佛系卡皮巴拉' : '🦆 战术小黄鸭'}`);
      });
    });
    panel.querySelectorAll('[data-tryon]').forEach((b) => {
      b.addEventListener('click', async () => {
        const slot = b.dataset.slot;
        const gid = b.dataset.tryon;
        // Toggle try-on cleanly: clicking "取消试穿" removes it immediately!
        if (this.tryOnOverrides?.[slot] === gid) {
          delete this.tryOnOverrides[slot];
          if (Object.keys(this.tryOnOverrides).every((k) => k === 'skin')) {
            delete this.tryOnOverrides.skin;
          }
          await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
          this._renderWardrobePanel();
          this.showToast('✖️ 已取消试穿，恢复原装备！');
          return;
        }
        this.tryOnOverrides.skin = 'mode_modular_casual';
        this.tryOnOverrides[slot] = gid;
        await this.worlds.wardrobe.updateGear(this.getEquippedGearIds(true));
        this._renderWardrobePanel();
        this.showToast('👀 免费 360° 试穿预览中！再点一次或点顶部「取消试穿」即可退出~');
      });
    });
    panel.querySelectorAll('[data-equip]').forEach((b) => {
      b.addEventListener('click', async () => {
        const gid = b.dataset.equip;
        const slot = b.dataset.slot;
        const isCore = b.dataset.core === '1';
        delete this.tryOnOverrides[slot];
        this.v3ExtraSlots.skin = 'mode_modular_casual';
        const curSlots = this.getEffectiveSlotMap(false);
        if (curSlots[slot] === gid) {
          this.v3ExtraSlots[slot] = '__NONE__';
        } else if (isCore) {
          delete this.v3ExtraSlots[slot];
          this.store.equipGear(gid);
        } else {
          this.v3ExtraSlots[slot] = gid;
        }
        this._saveExtraSlots();
        await this._syncAllHeroGear();
        this.refreshHud();
        this._renderWardrobePanel();
      });
    });
    panel.querySelectorAll('[data-unlock]').forEach((b) => {
      b.addEventListener('click', async () => {
        const gid = b.dataset.unlock;
        const item = byId.get(gid);
        if (!item) return;
        const pay = this.economy.spendCoins(item.costCoins);
        if (!pay.ok) {
          this.sound.playSoftHint();
          this.showToast(`🧱 还差 ${pay.needed} 枚积木币才能兑换「${item.name}」哦！`);
          return;
        }
        this.v3UnlockedIds.add(gid);
        this._saveV3Unlocks();
        this.v3ExtraSlots.skin = 'mode_modular_casual';
        this.v3ExtraSlots[item.slot] = gid;
        delete this.tryOnOverrides[item.slot];
        this._saveExtraSlots();
        await this._syncAllHeroGear();
        this.sound.playSuccess();
        this.refreshHud();
        this._renderWardrobePanel();
        this.showCheerBanner(`🎉 消耗 🧱${item.costCoins} 兑换配件：${item.icon} ${item.name}！`);
      });
    });
  }

  _renderWardrobeStageBar() {
    const bar = document.getElementById('wardrobe-stage-bar');
    if (!bar) return;
    if (this.view !== 'wardrobe') {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const angles = [
      ['front', '正面'],
      ['side', '右侧'],
      ['back', '背面'],
      ['iso', '斜45°'],
    ];
    const poses = [
      ['Idle', '待机'],
      ['Walk', '迈步'],
      ['Cheer', '欢呼'],
      ['Cast', '发射'],
    ];
    bar.innerHTML = `
      <div class="wb-stage-group">
        <span class="wb-stage-tag">🔄 视角</span>
        ${angles.map(([k, lbl]) => `<button class="wb-mini-btn ${this._wardrobeAngle === k ? 'active' : ''}" data-angle="${k}">${lbl}</button>`).join('')}
      </div>
      <div class="wb-stage-group">
        <span class="wb-stage-tag">🎭 动作</span>
        ${poses.map(([k, lbl]) => `<button class="wb-mini-btn ${this._wardrobePose === k ? 'active' : ''}" data-pose="${k}">${lbl}</button>`).join('')}
      </div>
    `;
    bar.querySelectorAll('[data-angle]').forEach((b) => {
      b.addEventListener('click', () => {
        this._wardrobeAngle = b.dataset.angle;
        this.worlds.wardrobe.snapAngle(b.dataset.angle);
        this._renderWardrobeStageBar();
      });
    });
    bar.querySelectorAll('[data-pose]').forEach((b) => {
      b.addEventListener('click', () => {
        const clicked = b.dataset.pose;
        // Toggle back to Idle when pressing an active non-Idle pose again!
        this._wardrobePose = this._wardrobePose === clicked && clicked !== 'Idle' ? 'Idle' : clicked;
        this.worlds.wardrobe.playPose(this._wardrobePose);
        this._renderWardrobeStageBar();
      });
    });
  }

  _renderHouseDock() {
    const panel = document.getElementById('house-panel');
    if (!panel || !this.worlds.house) return;
    panel.classList.remove('hidden');

    const sel = this.worlds.house.selectedFurnId;
    const picked = this.worlds.house.selectedPlacedItem;
    const mode = this.worlds.house.editMode;
    const canUndo = this.worlds.house.canUndo();
    const selMeta = FURNITURE_CATALOG.find((f) => f.id === sel);
    const pickedMeta = picked ? FURNITURE_CATALOG.find((f) => f.id === picked.id) : null;
    const wallet = this.economy.getWallet();
    const dockTab = this._houseDockTab || 'furniture';

    // Auto-show compact action controls if user selected an item or entered edit mode
    const isCollapsed = this._houseDockCollapsed && mode === 'browse' && !pickedMeta;
    panel.classList.toggle('collapsed', isCollapsed);

    if (isCollapsed) {
      panel.innerHTML = `
        <div class="house-mini-bar">
          <span class="house-mini-hint">🏠 温馨小屋 · 单指拖动旋转 / 双指缩放平移</span>
          <div class="btn-row" style="gap:6px;">
            <button class="action-btn secondary hs-compact-btn" id="hs-reset-cam">🎯 复位视角</button>
            <button class="action-btn gold hs-compact-btn" id="hs-toggle-dock">🔼 展开装扮</button>
            <button class="action-btn hs-compact-btn" id="hs-back">🏝️ 回生态岛</button>
          </div>
        </div>
      `;
      panel.querySelector('#hs-reset-cam')?.addEventListener('click', () => {
        this.sound.playPop();
        this.worlds.house.resetCamera();
      });
      panel.querySelector('#hs-toggle-dock')?.addEventListener('click', () => {
        this.sound.playPop();
        this._houseDockCollapsed = false;
        this._renderHouseDock();
      });
      panel.querySelector('#hs-back')?.addEventListener('click', () => this.switchView('island'));
      return;
    }

    const collectedBoxes = this.getCollectedBlindBoxes();
    const modeHint =
      dockTab === 'trophies'
        ? (collectedBoxes.length > 0
            ? `🎁 已陈列 ${collectedBoxes.length}/8 款盲盒在右后墙展示柜 · 点下方手办立刻镜头特写！`
            : '🎁 还没有拆出盲盒手办哦，闯关集章后拆开就会自动陈列在右后墙展示柜！')
        : dockTab === 'theme'
          ? (this._housePreviewTheme ? `👀 正在试看「${this._housePreviewTheme.name}」· 点下方兑换即可永久装上` : `🎨 主题壁纸地板商店（现有 🧱${wallet.coins} 积木币）`)
          : mode === 'move' && selMeta
            ? `✋ 移动「${selMeta.name}」· 点空地板放下`
            : mode === 'place' && selMeta
              ? `➕ 摆放「${selMeta.name}」· 点空地板放下，点「取消摆放」或再点图标退出`
              : mode === 'remove'
                ? '🧹 收纳模式 · 点房间家具即可收起'
                : pickedMeta
                  ? `🪑 已选中「${pickedMeta.name}」`
                  : '拖动可旋转视野 · 点家具调整 · 点墙上盲盒手办互动';

    panel.innerHTML = `
      <div class="house-head-row">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button class="chip-btn hs-compact-btn ${dockTab === 'furniture' ? 'active' : ''}" data-hs-tab="furniture" style="flex:0 0 auto;min-width:auto;">🪑 家具</button>
          <button class="chip-btn hs-compact-btn ${dockTab === 'theme' ? 'active' : ''}" data-hs-tab="theme" style="flex:0 0 auto;min-width:auto;">🎨 壁纸地板</button>
          <button class="chip-btn hs-compact-btn ${dockTab === 'trophies' ? 'active' : ''}" data-hs-tab="trophies" style="flex:0 0 auto;min-width:auto;">🎁 盲盒陈列 (${collectedBoxes.length}/8)</button>
          <strong class="house-head-title">${modeHint}</strong>
        </div>
        <div class="btn-row" style="gap:6px;">
          ${
            dockTab === 'furniture' && pickedMeta && mode === 'browse'
              ? `<button class="action-btn hs-compact-btn" id="hs-move-picked">✋ 移动</button>
                 <button class="action-btn gold hs-compact-btn" id="hs-rot-picked">🔄 旋转</button>
                 <button class="action-btn orange-mega hs-compact-btn" id="hs-del-picked">🧹 收起</button>
                 <button class="action-btn secondary hs-compact-btn" id="hs-cancel">✖️ 取消选中</button>`
              : ''
          }
          ${dockTab === 'furniture' && mode !== 'browse' ? `<button class="action-btn orange-mega hs-compact-btn" id="hs-cancel">✖️ 取消${mode === 'remove' ? '收纳' : mode === 'move' ? '移动' : '摆放'}</button>` : ''}
          ${dockTab === 'furniture' && (mode === 'place' || mode === 'move') ? `<button class="action-btn gold hs-compact-btn" id="hs-rot">🔄 旋转 (${this.worlds.house.placeRot * 90}°)</button>` : ''}
          ${dockTab === 'furniture' && !pickedMeta ? `<button class="chip-btn hs-compact-btn ${mode === 'remove' ? 'active' : ''}" id="hs-mode-remove" style="flex:0 0 auto;min-width:auto;">🧹 收纳</button>` : ''}
          ${dockTab === 'furniture' ? `<button class="action-btn secondary hs-compact-btn" id="hs-undo" ${canUndo ? '' : 'disabled'}>↩️ 撤销</button>` : ''}
          ${dockTab === 'furniture' ? `<button class="action-btn hs-compact-btn ${this._houseResetArmed ? 'danger-confirm' : 'ghost-danger'}" id="hs-reset">${this._houseResetArmed ? '⚠️ 再点一次确认重置' : '恢复默认'}</button>` : ''}
          <button class="action-btn secondary hs-compact-btn" id="hs-reset-cam" title="回到默认最佳俯视视角">🎯 复位</button>
          ${mode === 'browse' && !pickedMeta ? `<button class="action-btn secondary hs-compact-btn" id="hs-toggle-dock" title="收起底部栏看全屏小屋">🔽 收起</button>` : ''}
          <button class="action-btn hs-compact-btn" id="hs-back">🏝️ 回生态岛</button>
        </div>
      </div>
      ${
        dockTab === 'trophies'
          ? `<div class="furn-strip">
               ${
                 collectedBoxes.length === 0
                   ? `<div style="display:flex;align-items:center;gap:12px;padding:6px 4px;font-weight:800;font-size:14px;color:var(--ink-soft);">
                        <span>右后墙的「✨ 盲盒手办展示柜」正空着等你来填满哦！</span>
                        <button class="action-btn gold hs-compact-btn" id="hs-go-gacha">🎁 去成长中心拆盲盒</button>
                      </div>`
                   : `${collectedBoxes
                        .map(
                          (b) => `
                        <button class="trophy-dock-card" data-focus-box="${b.id}">
                          ${b.img ? `<img class="trophy-dock-img" src="${b.img}" alt="${b.alias}" />` : `<span style="font-size:28px;">${b.icon}</span>`}
                          <div style="text-align:left;">
                            <strong style="display:block;font-size:12.5px;">${b.alias}</strong>
                            <small style="color:#b85d00;font-weight:900;">👀 点我看展示柜</small>
                          </div>
                        </button>`
                        )
                        .join('')}
                      ${wallet.capsules > 0 ? `<button class="action-btn orange-mega hs-compact-btn" id="hs-go-gacha" style="flex:0 0 auto;align-self:center;">🎁 还有 ${wallet.capsules} 颗待拆</button>` : ''}`
               }
             </div>`
          : dockTab === 'theme'
          ? `<div class="furn-strip">
               ${HOUSE_THEME_CATALOG.map((t) => {
                 const unlocked = this.economy.isThemeUnlocked(t.id);
                 const isActive = !this._housePreviewTheme && wallet.activeTheme === t.id;
                 const isPreview = this._housePreviewTheme?.id === t.id;
                 const canBuy = (wallet.coins || 0) >= t.costCoins;
                 return `
                   <div class="theme-card ${isActive ? 'active' : isPreview ? 'previewing' : ''}">
                     <div class="theme-swatch" data-theme-pick="${t.id}" style="${t.wallTex ? `background-image:url('${t.wallTex}')` : `background:${t.floorBase}`}">
                       <span class="theme-badge">${isActive ? '✅ 使用中' : isPreview ? '👀 试看' : unlocked ? '已拥有' : `🧱${t.costCoins}`}</span>
                     </div>
                     <div class="theme-meta">
                       <strong style="font-size:12.5px;">${t.icon} ${t.name}</strong>
                       ${
                         unlocked
                           ? `<button class="action-btn hs-compact-btn ${isActive ? 'secondary' : ''}" data-theme-use="${t.id}" ${isActive ? 'disabled' : ''}>${isActive ? '已换上' : '换上'}</button>`
                           : `<div style="display:flex;gap:4px;">
                                <button class="action-btn secondary hs-compact-btn" data-theme-preview="${t.id}">${isPreview ? '还原' : '试看'}</button>
                                <button class="action-btn gold hs-compact-btn" data-theme-buy="${t.id}" ${canBuy ? '' : 'disabled'}>${canBuy ? '🔓 买' : '🔒'} 🧱${t.costCoins}</button>
                              </div>`
                       }
                     </div>
                   </div>`;
               }).join('')}
             </div>`
          : `<div class="furn-strip">
               ${FURNITURE_CATALOG.map((f) => {
                 const unlocked = this.worlds.house.isFurnitureUnlocked(f.id);
                 const reqCoins = FURNITURE_COIN_PRICES[f.id] ?? (f.cost || 1) * 6;
                 const canUnlock = !unlocked && (wallet.coins || 0) >= reqCoins;
                 return `
                   <button class="furn-item ${f.id === sel && mode === 'place' ? 'selected' : ''} ${canUnlock ? 'can-unlock' : ''}" data-fid="${f.id}" data-locked="${unlocked ? '0' : '1'}" data-req="${reqCoins}">
                     <div class="furn-icon">${f.icon}</div>
                     <div>${f.name}</div>
                     ${
                       unlocked
                         ? ''
                         : canUnlock
                           ? `<small style="color:#146c43;font-weight:900;">🔓 🧱${reqCoins}兑换</small>`
                           : `<small style="color:#b85d00;font-weight:900;">🔒 需🧱${reqCoins}</small>`
                     }
                   </button>`;
               }).join('')}
             </div>`
      }
    `;

    panel.querySelectorAll('[data-hs-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this._houseDockTab = b.dataset.hsTab;
        if (this._houseDockTab !== 'theme' && this._housePreviewTheme) {
          this._housePreviewTheme = null;
          const activeMeta = HOUSE_THEME_CATALOG.find((t) => t.id === this.economy.getWallet().activeTheme) || HOUSE_THEME_CATALOG[0];
          this.worlds.house.applyTheme(activeMeta);
        }
        if (this._houseDockTab === 'trophies') {
          this.worlds.house.focusOnBlindBoxShowcase();
        }
        this.sound.playPop();
        this._renderHouseDock();
      });
    });
    panel.querySelectorAll('[data-focus-box]').forEach((b) => {
      b.addEventListener('click', () => {
        const bid = b.dataset.focusBox;
        this.worlds.house.focusOnBlindBoxShowcase(bid);
        const found = collectedBoxes.find((x) => x.id === bid);
        if (found) {
          this.showToast(`🎁 【${found.rarity}】${found.alias}：「${found.quote}」`, 3200);
        }
      });
    });
    panel.querySelector('#hs-go-gacha')?.addEventListener('click', async () => {
      await this.switchView('island');
      this.openModal('growth');
    });
    panel.querySelectorAll('[data-theme-use], [data-theme-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const tid = b.dataset.themeUse || b.dataset.themePick;
        const meta = HOUSE_THEME_CATALOG.find((t) => t.id === tid);
        if (!meta) return;
        if (this.economy.isThemeUnlocked(tid)) {
          this._housePreviewTheme = null;
          this.economy.unlockAndApplyTheme(tid);
          this.worlds.house.applyTheme(meta);
          this.sound.playSuccess();
          this.showToast(`🎨 已换上「${meta.name}」主题壁纸！`);
        } else {
          this._housePreviewTheme = this._housePreviewTheme?.id === tid ? null : meta;
          const target = this._housePreviewTheme || HOUSE_THEME_CATALOG.find((t) => t.id === this.economy.getWallet().activeTheme) || HOUSE_THEME_CATALOG[0];
          this.worlds.house.applyTheme(target);
          this.sound.playPop();
        }
        this._renderHouseDock();
      });
    });
    panel.querySelectorAll('[data-theme-preview]').forEach((b) => {
      b.addEventListener('click', () => {
        const tid = b.dataset.themePreview;
        const meta = HOUSE_THEME_CATALOG.find((t) => t.id === tid);
        if (!meta) return;
        this._housePreviewTheme = this._housePreviewTheme?.id === tid ? null : meta;
        const target = this._housePreviewTheme || HOUSE_THEME_CATALOG.find((t) => t.id === this.economy.getWallet().activeTheme) || HOUSE_THEME_CATALOG[0];
        this.worlds.house.applyTheme(target);
        this.sound.playPop();
        this._renderHouseDock();
      });
    });
    panel.querySelectorAll('[data-theme-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const tid = b.dataset.themeBuy;
        const res = this.economy.unlockAndApplyTheme(tid);
        if (!res.ok) {
          this.sound.playSoftHint();
          this.showToast(`🧱 还差 ${res.needed || 1} 枚积木币就能买下这套主题壁纸哦！`);
          return;
        }
        this._housePreviewTheme = null;
        this.worlds.house.applyTheme(res.theme);
        this.sound.playVictory();
        this.refreshHud();
        this.showCheerBanner(`🎉 已买下并装上「${res.theme.name}」！`);
        this._renderHouseDock();
      });
    });

    panel.querySelector('#hs-reset-cam')?.addEventListener('click', () => {
      this.sound.playPop();
      this.worlds.house.resetCamera();
    });
    panel.querySelector('#hs-toggle-dock')?.addEventListener('click', () => {
      this.sound.playPop();
      this._houseDockCollapsed = true;
      this._renderHouseDock();
    });

    panel.querySelector('#hs-move-picked')?.addEventListener('click', async () => {
      await this.worlds.house.startMovingSelectedPlaced();
      this._renderHouseDock();
    });
    panel.querySelector('#hs-rot-picked')?.addEventListener('click', async () => {
      const ok = await this.worlds.house.rotateSelectedPlacedInPlace();
      if (!ok) this.showToast('🧱 离墙壁太近转不开啦，先点「移动」挪一格吧~', 2200);
      this._renderHouseDock();
    });
    panel.querySelector('#hs-del-picked')?.addEventListener('click', async () => {
      const ok = await this.worlds.house.removeSelectedPlaced();
      if (ok) this.showToast('🧹 已收起这件家具（点「撤销」可找回）', 2200);
      this._renderHouseDock();
    });
    panel.querySelector('#hs-cancel')?.addEventListener('click', async () => {
      await this.worlds.house.cancelSelection();
      this._renderHouseDock();
    });
    panel.querySelector('#hs-mode-remove')?.addEventListener('click', () => {
      if (this.worlds.house.editMode === 'remove') this.worlds.house.cancelSelection();
      else this.worlds.house.setEditMode('remove');
      this._renderHouseDock();
    });
    panel.querySelector('#hs-rot')?.addEventListener('click', () => {
      this.worlds.house.rotateSelected();
      this._renderHouseDock();
    });
    panel.querySelector('#hs-undo')?.addEventListener('click', async () => {
      this._houseResetArmed = false;
      clearTimeout(this._houseResetTimer);
      const ok = await this.worlds.house.undo();
      if (ok) this.showToast('↩️ 已撤销上一步家具操作！');
      this._renderHouseDock();
    });
    panel.querySelector('#hs-reset')?.addEventListener('click', async () => {
      if (!this._houseResetArmed) {
        this._houseResetArmed = true;
        this.sound.playSoftHint();
        this.showToast('⚠️ 再点一次「确认重置」才会恢复初始布局哦~', 3200);
        clearTimeout(this._houseResetTimer);
        this._houseResetTimer = setTimeout(() => {
          this._houseResetArmed = false;
          if (this.view === 'house') this._renderHouseDock();
        }, 4200);
        this._renderHouseDock();
        return;
      }
      this._houseResetArmed = false;
      clearTimeout(this._houseResetTimer);
      await this.worlds.house.resetDefaultLayout();
      this._renderHouseDock();
      this.showToast('🏠 已恢复默认布局（点「撤销」可找回之前的摆放）', 2600);
    });
    panel.querySelector('#hs-back')?.addEventListener('click', () => this.switchView('island'));
    panel.querySelectorAll('[data-fid]').forEach((b) => {
      b.addEventListener('click', () => {
        const fid = b.dataset.fid;
        if (b.dataset.locked === '1') {
          const need = Number(b.dataset.req || 12);
          const pay = this.economy.spendCoins(need);
          if (pay.ok) {
            this.worlds.house.unlockFurniture(fid);
            this.worlds.house.selectFurniture(fid);
            this.refreshHud();
            this.showCheerBanner(`🎉 消耗 🧱${need} 解锁新家具！点空地板即可摆放~`);
          } else {
            this.sound.playSoftHint();
            this.showToast(`🧱 还差 ${pay.needed} 枚积木币就能兑换这件精致家具哦！`);
          }
          this._renderHouseDock();
          return;
        }
        this.worlds.house.selectFurniture(fid);
        this._renderHouseDock();
      });
    });
  }

  async triggerPhotoDrone() {
    if (!this.photoDrone) return;
    const focus =
      this.view === 'island' && this.worlds.island?.heroPos
        ? this.worlds.island.heroPos.clone().add(new THREE.Vector3(0, 0.7, 0))
        : new THREE.Vector3(0, 1.1, 0);

    document.getElementById('landmark-labels')?.classList.add('hidden');
    document.getElementById('quest-hub-wrap')?.classList.add('hidden');
    document.getElementById('subject-popover')?.classList.add('hidden');
    document.getElementById('top-hud')?.classList.add('hidden');
    document.getElementById('bottom-dock')?.classList.add('hidden');

    if (this.view === 'island') {
      this.worlds.island?.setControlsEnabled?.(false);
    }

    const camPos = await this.photoDrone.open(focus);
    if (this.view === 'island' && camPos) {
      // Automatically turn hero to face the Photo Drone camera -> 100% smiling front close-up!
      this.worlds.island.facePoint(camPos[0], camPos[2]);
      this.worlds.island.hero?.playAnim('Cheer', true);
    }

    const ov = document.getElementById('drone-overlay');
    if (!ov) return;
    ov.classList.remove('hidden');
    ov.innerHTML = `
      <div class="drone-frame"></div>
      <div class="drone-bar">🚁 3D 拍照无人机已就位 · 正面萌照特写构图</div>
      <div class="drone-bar">
        <button class="action-btn orange-mega" id="dr-snap">📸 咔嚓！拍纪念明信片</button>
        <button class="action-btn secondary" id="dr-close">收起无人机</button>
      </div>
    `;

    ov.querySelector('#dr-snap')?.addEventListener('click', () => {
      const flash = document.createElement('div');
      flash.className = 'flash-white';
      document.body.appendChild(flash);
      setTimeout(() => flash.remove(), 460);

      const heroMeta = constants.CHARACTER_CATALOG.find((c) => c.id === this.getActiveHeroId());
      const res = this.photoDrone.capturePostcard(`${heroMeta?.name || '小特工'} · 生态岛纪念`);
      this.closePhotoDrone();
      this.showToast(res ? '📸 纪念明信片已存好！' : '📸 已拍好纪念照！', 2800);
      this.openModal('postcards');
    });
    ov.querySelector('#dr-close')?.addEventListener('click', () => this.closePhotoDrone());
  }

  closePhotoDrone() {
    const wasActive = Boolean(this.photoDrone?.active);
    this.photoDrone?.close();
    document.getElementById('drone-overlay')?.classList.add('hidden');
    document.getElementById('top-hud')?.classList.remove('hidden');
    if (this.view === 'island') {
      if (wasActive && this.worlds.island?.controls) {
        this.engine.camera.position.copy(this.photoDrone.savedCameraPos);
        this.worlds.island.controls.target.copy(this.photoDrone.savedCameraLook);
        this.worlds.island.setControlsEnabled(true);
      }
      document.getElementById('bottom-dock')?.classList.remove('hidden');
      document.getElementById('landmark-labels')?.classList.remove('hidden');
      document.getElementById('quest-hub-wrap')?.classList.remove('hidden');
    }
  }

  showToast(msg, ms = 2600) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  showCheerBanner(msg, ms = 1800) {
    const el = document.getElementById('fx-cheer-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._cheerTimer);
    this._cheerTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  flushDeferredEyeRest() {
    if (!this.eyeRestPending) return;
    this.eyeRestPending = false;
    document.getElementById('eye-timer')?.classList.remove('eye-due');
    this.openModal('eyerest');
  }

  _tickEyeTimer() {
    const sec = Math.floor((Date.now() - this.startEpoch) / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    const el = document.getElementById('eye-timer');
    if (el) el.textContent = this.eyeRestPending ? `👀 ${mm}:${ss} 休息` : `👀 ${mm}:${ss}`;
    if (sec >= 1200 && !this.eyeWarningShown) {
      this.eyeWarningShown = true;
      const busyInQuestion =
        this.view === 'mission' &&
        (this.missionCtrl?.subject === 'pinyin' ||
          ['AIMING', 'WRONG_1_HINT', 'WRONG_2_ALLY_DEMO'].includes(this.missionCtrl?.ctx?.phase));
      if (busyInQuestion) {
        this.eyeRestPending = true;
        el?.classList.add('eye-due');
        this.showToast('👀 专注满 20 分钟啦，做完这题就休息一下小眼睛吧~', 3200);
      } else {
        this.openModal('eyerest');
      }
    }
  }
}

const app = new PokopiaApp();
app.boot();
