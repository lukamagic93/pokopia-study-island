/**
 * Pokopia V3 Unified Growth Center & Modals Controller (P0 + P1 Upgraded)
 * - 5 Clean Tabs in one Hub: 🎁 盲盒与勋章 · 👨‍👩‍👧 家长学情与超市 · 🎯 错题靶场（原位重练） · 📖 阅读木屋 · 📸 明信片墙
 * - Real HLR In-Place Single-Question Mistake Micro-Drill (updates real WorkspaceStore HLR!)
 * - Parent Voucher Confirmation (confirmVoucher / cancelVoucher) + Custom Family Wish Creator (addCustomReward)
 * - Gentle 20-Minute Eye-Rest Countdown Card
 */

import { PARENT_DIFFICULTY_MODES, V3_BOX_THEME } from '../engine/economyV3.js';

const { constants, content } = window.BlockAgentEngine;

const BADGE_SVG_MAP = {
  badge_first_mission:      '../assets/v3/ui/badge_first_mission.svg',
  badge_streak_3:           '../assets/v3/ui/badge_streak_3.svg',
  badge_star_30:            '../assets/v3/ui/badge_star_30.svg',
  badge_all_subjects:       '../assets/v3/ui/badge_all_subjects.svg',
  badge_pinyin_forge:       '../assets/v3/ui/badge_pinyin_forge.svg',
  badge_blindbox_collector: '../assets/v3/ui/badge_blindbox_collector.svg',
};

export class ModalsController {
  constructor(app) {
    this.app = app;
    this.backdrop = document.getElementById('modal-backdrop');
    this.card = document.getElementById('modal-card');
    this._eyeTimer = null;
    this._mistakeAutoReturnTimer = null;
    this._activeMistake = null;
    this._mistakeTryCount = 0;
    this._mistakeTriedWrongIds = new Set();
    this._readingSolved = false;
    this._lastOpenedBox = null;
    this._parentUnlocked = false;
    this._parentGateOpen = false;
    this._currentModalType = null;
    this._currentHubTab = 'archive';
    this._mistakeSubjectFilter = 'all';
    this._showResolvedMistakes = false;
  }

  _clearMistakeTimer() {
    if (this._mistakeAutoReturnTimer) {
      clearTimeout(this._mistakeAutoReturnTimer);
      this._mistakeAutoReturnTimer = null;
    }
  }

  open(type = 'growth') {
    if (!this.backdrop || !this.card) return;
    this._clearMistakeTimer();
    this.backdrop.classList.remove('hidden');
    this._activeMistake = null;
    this._mistakeTryCount = 0;
    this._mistakeTriedWrongIds = new Set();
    this._readingSolved = false;
    this._lastOpenedBox = null;
    this._parentGateOpen = false;
    this._mistakeSubjectFilter = 'all';
    this._showResolvedMistakes = false;
    this._currentModalType = type;
    if (type === 'reading') this._renderHub('reading');
    else if (type === 'mistakes') this._renderHub('mistakes');
    else if (type === 'postcards') this._renderHub('postcards');
    else if (type === 'market') this._renderHub('market');
    else if (type === 'eyerest') this._renderEyeRest();
    else if (type === 'grade') this._renderGradeModal();
    else if (type === 'install') this._renderInstallGuideModal();
    else {
      // Smart default tab: if unopened capsules == 0 and there are due mistakes, land directly on Mistakes!
      this.app.growth.syncFromStore(this.app.store);
      const wallet = this.app.economy.getWallet();
      const mistakeSummary = this._collectMistakesSummary();
      const smartTab = (wallet.capsules || 0) > 0 ? 'archive' : mistakeSummary.unresolved.length > 0 ? 'mistakes' : 'archive';
      this._renderHub(smartTab);
    }
  }

  refreshIfOpen() {
    if (!this.backdrop || this.backdrop.classList.contains('hidden')) return;
    this._clearMistakeTimer();
    if (this._currentModalType === 'grade') this._renderGradeModal();
    else if (this._currentModalType && this._currentModalType !== 'eyerest') {
      this._renderHub(this._currentHubTab || 'archive');
    }
  }

  close() {
    clearInterval(this._eyeTimer);
    this._eyeTimer = null;
    this._clearMistakeTimer();
    this._activeMistake = null;
    this._mistakeTryCount = 0;
    this._mistakeTriedWrongIds = new Set();
    this._parentGateOpen = false;
    this._currentModalType = null;
    this.backdrop?.classList.add('hidden');
  }

  _collectMistakesSummary() {
    const activeGrade = this.app.getActiveGrade?.() || 'grade2';
    const enabledSubjects = this.app.getSubjectsForGrade?.(activeGrade) || ['chinese', 'math', 'english', 'science', 'pinyin'];
    const nonPinyin = enabledSubjects.filter((s) => s !== 'pinyin');
    const unresolved = [];
    const resolved = [];
    const countsBySubject = { all: 0, chinese: 0, math: 0, english: 0, science: 0, pinyin: 0 };

    for (const s of nonPinyin) {
      const list = this.app.store.getMistakes(s, { includeResolved: true }) || [];
      list.forEach((m) => {
        const entry = { kind: 'question', subject: s, ...m };
        if (m.resolved) {
          resolved.push(entry);
        } else {
          unresolved.push(entry);
          countsBySubject[s] = (countsBySubject[s] || 0) + 1;
        }
      });
    }

    if (enabledSubjects.includes('pinyin')) {
      const pyList = this.app.economy.getPinyinMistakes(activeGrade, { includeResolved: true }) || [];
      pyList.forEach((m) => {
        const entry = { kind: 'pinyin', subject: 'pinyin', ...m };
        if (m.resolved) {
          resolved.push(entry);
        } else {
          unresolved.push(entry);
          countsBySubject.pinyin += 1;
        }
      });
    }

    // Sort unresolved by HLR urgency: dueNow -> highest wrongCount -> oldest lastReviewedAt!
    unresolved.sort((a, b) => {
      const dueA = a.dueNow ? 1 : 0;
      const dueB = b.dueNow ? 1 : 0;
      if (dueB !== dueA) return dueB - dueA;
      const wDiff = (b.wrongCount || 1) - (a.wrongCount || 1);
      if (wDiff !== 0) return wDiff;
      return (a.lastReviewedAt || a.updatedAt || 0) - (b.lastReviewedAt || b.updatedAt || 0);
    });
    resolved.sort((a, b) => (b.lastReviewedAt || b.updatedAt || 0) - (a.lastReviewedAt || a.updatedAt || 0));
    countsBySubject.all = unresolved.length;

    return { unresolved, resolved, countsBySubject, enabledSubjects };
  }

  _collectSortedMistakes() {
    return this._collectMistakesSummary().unresolved;
  }

  _renderGrowth(tab = 'archive') {
    this._renderHub(tab);
  }

  _renderHub(tab = 'archive') {
    this._currentHubTab = tab;
    this.app.growth.syncFromStore(this.app.store);
    const archive = this.app.growth.getGrowthArchive();
    const market = this.app.growth.getMarketSnapshot();
    const wallet = this.app.economy.getWallet();
    const mistakeSummary = this._collectMistakesSummary();
    const postcards = this.app.photoDrone?.listPostcards() || [];
    const activeGrade = this.app.getActiveGrade?.() || 'grade2';
    const gradeLabel = activeGrade === 'grade4' ? '🚀 四年级上册' : '🎒 二年级上册';

    // Keep Cozy House 3D trophy showcase in sync whenever growth center opens!
    this.app.worlds.house?.syncBlindBoxTrophies?.(this.app.getCollectedBlindBoxes());

    this.card.innerHTML = `
      <div class="modal-header">
        <h2 style="margin:0;">${tab === 'mistakes' ? '📕 学习进度与错题本' : '🏆 成长中心'} <span class="grade-badge-inline ${activeGrade}">${gradeLabel}</span></h2>
        <button class="action-btn secondary" id="md-close">✕ 关闭</button>
      </div>
      <div class="hub-tab-row">
        <button class="chip-btn hub-tab ${tab === 'archive' ? 'active' : ''}" data-gtab="archive">🎁 盲盒勋章 <small class="tab-cnt">${archive.collectedBoxCount}/${archive.totalBoxCount}</small></button>
        <button class="chip-btn hub-tab ${tab === 'market' ? 'active' : ''}" data-gtab="market">👨‍👩‍👧 家长超市 <small class="tab-cnt">⚡${wallet.parentPoints}</small></button>
        <button class="chip-btn hub-tab ${tab === 'mistakes' ? 'active' : ''}" data-gtab="mistakes">📕 错题本 <small class="tab-cnt ${mistakeSummary.unresolved.length > 0 ? 'tab-cnt-alert' : ''}">${mistakeSummary.unresolved.length}</small></button>
        <button class="chip-btn hub-tab ${tab === 'reading' ? 'active' : ''}" data-gtab="reading">📖 阅读木屋</button>
        <button class="chip-btn hub-tab ${tab === 'postcards' ? 'active' : ''}" data-gtab="postcards">📸 明信片 <small class="tab-cnt">${postcards.length}</small></button>
      </div>
      <div id="growth-tab-body"></div>
    `;

    this.card.querySelector('#md-close')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-gtab]').forEach((b) => {
      b.addEventListener('click', () => {
        this._clearMistakeTimer();
        this._activeMistake = null;
        this._parentGateOpen = false;
        this._renderHub(b.dataset.gtab);
      });
    });

    const body = this.card.querySelector('#growth-tab-body');
    if (tab === 'archive') this._fillArchiveTab(body, archive);
    else if (tab === 'market') this._fillParentMarketTab(body, archive, market);
    else if (tab === 'mistakes') this._fillMistakesTab(body, mistakeSummary);
    else if (tab === 'reading') this._fillReadingTab(body);
    else this._fillPostcardsTab(body, postcards);
  }

  _fillArchiveTab(body, archive) {
    const badges = archive.badges || [];
    const wallet = this.app.economy.getWallet();
    const opened = this._lastOpenedBox;
    const stampHint =
      wallet.dailyCapsulesGranted >= wallet.dailyCapsuleLimit
        ? '今日 2 颗盲盒已全部领满，明天继续集章！'
        : `今日集章 ${wallet.dailyStampCount % 2}/2 · 再完成 ${wallet.stampsNeededForNext} 项学习任务即得 1 颗盲盒（每日最多 2 颗）`;

    body.innerHTML = `
      <div class="mini-card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:12px;background:linear-gradient(135deg,#fff6d6,#ffebc2);">
        <div>
          <strong style="font-size:16.5px;">⭐ 荣誉星光 ${wallet.stars} · 🧱 积木币 ${wallet.coins} · 🔥 连续 ${archive.streakDays} 天 · 🎁 待拆盲盒 ${wallet.capsules}</strong>
          <div style="font-size:13px;color:var(--ink-soft);margin-top:4px;font-weight:700;">${stampHint}</div>
        </div>
        ${
          wallet.capsules > 0
            ? `<button class="action-btn orange-mega" id="btn-open-gacha">🎁 拆开 1 颗盲盒！</button>`
            : `<button class="action-btn gold" id="btn-go-earn-box">🚀 去闯关集章</button>`
        }
      </div>

      ${
        opened
          ? `<div class="mini-card" style="margin-bottom:14px;background:linear-gradient(135deg,#e9fff3,#fff7d6);border:3px solid #22b573;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
               <div style="display:flex;align-items:center;gap:14px;">
                 ${
                   opened.theme.img
                     ? `<img class="box-reveal-img" src="${opened.theme.img}" alt="${opened.theme.alias}" />`
                     : `<div style="font-size:48px;line-height:1;">${opened.theme.icon}</div>`
                 }
                 <div>
                   <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                     <span class="mission-badge" style="background:#ffbe2e;color:#4f2500;">${opened.box.rarity || 'SSR'}</span>
                     <span class="mission-badge" style="background:#16a35e;color:#fff;">${opened.isNew ? '🆕 解锁全新手办！' : '✨ 再次抽中收藏！'}</span>
                   </div>
                   <strong style="display:block;font-size:19px;margin:4px 0 2px;">🎉 恭喜拆出：${opened.theme.alias}</strong>
                   <div style="font-size:13.5px;color:var(--ink-soft);font-weight:700;">「${opened.box.quote || '已自动陈列到温馨小屋右后墙的金色盲盒展示柜上啦！'}」</div>
                 </div>
               </div>
               <button class="action-btn gold" id="btn-view-in-house">🏠 去小屋展示柜看它</button>
             </div>`
          : ''
      }

      ${
        badges.length > 0
          ? `<div style="margin-bottom:16px;">
               <div class="section-label">🏅 成长勋章墙（已点亮 ${badges.filter((b) => b.unlocked).length}/${badges.length}）</div>
               <div class="badge-grid">
                 ${badges
                   .map((bg) => {
                     const svgSrc = BADGE_SVG_MAP[bg.id];
                     return `
                       <div class="badge-tile ${bg.unlocked ? 'unlocked' : 'locked'}" title="${bg.desc || ''}">
                         ${svgSrc ? `<img class="badge-img" src="${svgSrc}" alt="${bg.title || bg.name}" />` : `<span style="font-size:28px;">${bg.unlocked ? '🏅' : '🔒'}</span>`}
                         <div class="badge-meta">
                           <strong>${bg.title || bg.name}</strong>
                           <small>${bg.desc || ''}</small>
                         </div>
                       </div>`;
                   })
                   .join('')}
               </div>
             </div>`
          : ''
      }

      <div class="section-label">✨ 生态岛盲盒手办图鉴（已集齐 ${archive.collectedBoxCount}/${archive.totalBoxCount} 款）</div>
      <div class="modal-grid">
        ${(archive.blindBoxes || [])
          .map((b, idx) => {
            const theme = V3_BOX_THEME[b.id] || Object.values(V3_BOX_THEME)[idx % 8] || { icon: '🎁', alias: b.name };
            const isJustOpened = opened && opened.box.id === b.id;
            return `
              <div class="mini-card box-card ${b.collected ? 'collected' : 'uncollected'} ${isJustOpened ? 'just-opened' : ''}">
                <div class="box-art-wrap">
                  ${
                    theme.img
                      ? `<img class="box-art ${b.collected ? '' : 'box-art-locked'}" src="${theme.img}" alt="${theme.alias}" loading="lazy" />`
                      : `<span style="font-size:40px;">${b.collected ? theme.icon : '❓'}</span>`
                  }
                  ${!b.collected ? `<span class="box-mystery-mark">❓</span>` : ''}
                  <span class="mission-badge box-rarity-pill">${b.rarity}${b.count > 1 ? ` ×${b.count}` : ''}</span>
                </div>
                <strong style="display:block;margin:8px 0 3px;font-size:15px;">${b.collected ? theme.alias : '神秘盲盒款'}</strong>
                <p style="font-size:12px;color:var(--ink-soft);margin:0;">${b.collected ? b.quote : '集章拆盲盒即可解锁手办并陈列到温馨小屋展示柜~'}</p>
                ${b.collected ? `<button class="action-btn secondary" data-view-box="${b.id}" style="margin-top:8px;min-height:34px;padding:4px 10px;font-size:12.5px;width:100%;">🏠 去小屋展示柜看它</button>` : ''}
              </div>`;
          })
          .join('')}
      </div>
    `;
    body.querySelector('#btn-open-gacha')?.addEventListener('click', () => {
      const res = this.app.economy.openCapsule();
      const box = res?.item || res?.box;
      if (res?.ok && box) {
        const theme = V3_BOX_THEME[box.id] || { icon: '🎁', alias: box.name || '神秘手办' };
        this._lastOpenedBox = { box, theme, isNew: Boolean(res.isNew) };
        this.app.sound.playVictory();
        this.app.refreshHud();
        this.app.worlds.house?.syncBlindBoxTrophies?.(this.app.getCollectedBlindBoxes());
        this.app.showCheerBanner(`🎉 拆出【${box.rarity || 'SSR'}】${theme.icon} ${theme.alias}！`, 2800);
        this._renderHub('archive');
      } else {
        this.app.showToast('🎁 暂时没有待拆盲盒啦，完成 2 项任务即可领 1 颗！');
        this._renderHub('archive');
      }
    });
    body.querySelector('#btn-view-in-house')?.addEventListener('click', () => {
      const bid = opened?.box?.id || null;
      this.close();
      this.app.switchView('house', { focusBoxId: bid });
    });
    body.querySelectorAll('[data-view-box]').forEach((b) => {
      b.addEventListener('click', () => {
        const bid = b.dataset.viewBox;
        this.close();
        this.app.switchView('house', { focusBoxId: bid });
      });
    });
    body.querySelector('#btn-go-earn-box')?.addEventListener('click', () => {
      const nextRec = this.app._getNextRecommendedSubject?.();
      this.close();
      if (nextRec) this.app.openSubject(nextRec.id);
    });
  }

  _fillParentMarketTab(body, archive, market) {
    const wallet = this.app.economy.getWallet();
    const rawDays = archive.last14Days || archive.starHistory || archive.recentDays || [];
    const days = rawDays.slice(-7);
    const maxStars = Math.max(4, ...days.map((d) => Number(d.stars || d.earnedStars || 0)));
    const vouchers = this.app.economy.getVouchers();
    const pendingVouchers = vouchers.filter((v) => v.status === 'pending_parent' || v.status === 'pending' || !v.status);
    const availPts = wallet.parentPoints;

    body.innerHTML = `
      <div class="mini-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <strong style="font-size:16px;">📊 近 7 天学习趋势</strong>
          <span class="mission-badge">连续专注 ${archive.streakDays || 0} 天 · 可兑心愿 ⚡${availPts} 点 · ${wallet.parentDifficultyLabel}</span>
        </div>
        <div style="display:flex;gap:10px;align-items:flex-end;height:86px;padding:6px 4px;">
          ${(days.length > 0 ? days : [{ shortLabel: '今天', stars: archive.todayStars || 0, isToday: true }])
            .map((d) => {
              const s = Number(d.stars || d.earnedStars || 0);
              const h = s > 0 ? Math.max(18, Math.round((s / maxStars) * 56)) : 8;
              const lbl = d.isToday ? '今天' : String(d.shortLabel || d.label || d.dateStr || '').slice(-5);
              return `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;">
                  <small style="font-weight:900;font-size:12px;color:${s > 0 ? '#b85d00' : '#a8927a'};">${s > 0 ? `⭐${s}` : '0'}</small>
                  <div style="width:100%;max-width:44px;height:${h}px;border-radius:10px;background:${s > 0 ? 'linear-gradient(180deg,#ffd54a,#f59614)' : '#efe4d2'};"></div>
                  <small style="font-size:11.5px;font-weight:${d.isToday ? '900' : '700'};color:${d.isToday ? '#b85d00' : 'var(--ink-soft)'};">${lbl}</small>
                </div>`;
            })
            .join('')}
        </div>
      </div>

      ${
        pendingVouchers.length > 0
          ? `<div class="mini-card" style="margin-bottom:14px;background:#eefbf3;border-color:#72d69f;">
               <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                 <strong style="font-size:16px;">🎟️ 待核销的亲子兑换券（${pendingVouchers.length} 张）</strong>
                 ${!this._parentUnlocked ? `<button class="action-btn secondary" id="btn-open-parent-gate-v" style="min-height:36px;padding:5px 12px;font-size:13px;">🔒 家长验证后核销</button>` : ''}
               </div>
               <div style="display:flex;flex-direction:column;gap:8px;">
                 ${pendingVouchers
                   .map(
                     (v) => {
                       const vid = v.voucherId || v.id;
                       const vdate = v.dateStr || v.createdDate || '';
                       return `
                   <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 12px;border-radius:14px;background:#fff;">
                     <div><strong>${v.title}</strong> <small style="color:var(--ink-soft);">（⚡${v.costPoints} 点${vdate ? ` · ${vdate}` : ''}）</small></div>
                     ${
                       this._parentUnlocked
                         ? `<div style="display:flex;gap:8px;">
                              <button class="action-btn" data-confirm-v="${vid}">✅ 确认兑现</button>
                              <button class="action-btn secondary" data-cancel-v="${vid}">↩️ 退回点数</button>
                            </div>`
                         : `<span class="mission-badge" style="background:#fff4db;color:#8a4b00;">请爸爸妈妈来核销</span>`
                     }
                   </div>`;
                     }
                   )
                   .join('')}
               </div>
             </div>`
          : ''
      }

      <div class="mini-card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:${this._parentUnlocked || this._parentGateOpen ? '10px' : '0'};">
          <div>
            <strong style="font-size:15px;">🔐 家长管理区（调节积分节奏 / 添加心愿 / 核销兑换券）</strong>
            <div style="font-size:12.5px;color:var(--ink-soft);">${this._parentUnlocked ? '已解锁家长权限，可调节攒分难易度、定制心愿与核销兑换券' : '为防止小朋友误操作，需先回答 1 道速算题进入'}</div>
          </div>
          ${
            this._parentUnlocked
              ? `<button class="action-btn secondary" id="btn-lock-parent" style="min-height:38px;padding:6px 12px;font-size:13px;">🔒 重新锁定</button>`
              : `<button class="action-btn gold" id="btn-open-parent-gate" style="min-height:38px;padding:6px 14px;font-size:14px;">${this._parentGateOpen ? '收起验证' : '🔓 家长解锁'}</button>`
          }
        </div>
        ${
          !this._parentUnlocked && this._parentGateOpen
            ? `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:10px 14px;border-radius:14px;background:#fff7e0;border:2px solid #f0c975;">
                 <strong style="font-size:15px;">家长速算验证：14 × 6 = ?</strong>
                 <div style="display:flex;gap:8px;">
                   <button class="action-btn secondary" data-pg-ans="78" style="min-height:40px;padding:6px 16px;">78</button>
                   <button class="action-btn secondary" data-pg-ans="84" style="min-height:40px;padding:6px 16px;">84</button>
                   <button class="action-btn secondary" data-pg-ans="92" style="min-height:40px;padding:6px 16px;">92</button>
                 </div>
               </div>`
            : ''
        }
        ${
          this._parentUnlocked
            ? `<div style="margin-bottom:12px;padding:10px 12px;border-radius:14px;background:#fff8e6;border:1.5px solid #edd099;">
                 <div style="font-size:13px;font-weight:900;margin-bottom:6px;">🎚️ 亲子积分获取节奏（当前：${wallet.parentDifficultyLabel}）</div>
                 <div class="btn-row" style="gap:6px;">
                   ${Object.values(PARENT_DIFFICULTY_MODES)
                     .map(
                       (m) => `<button class="chip-btn ${wallet.parentDifficulty === m.key ? 'active' : ''}" data-pdiff="${m.key}" style="min-height:38px;font-size:13px;padding:6px 10px;" title="${m.desc}">${m.label}</button>`
                     )
                     .join('')}
                 </div>
               </div>
               <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                 <input id="custom-wish-title" type="text" placeholder="例如：周末去动物园 / 多听一集故事" style="flex:1;min-width:180px;padding:10px 14px;border-radius:14px;border:2px solid #dfc092;font-size:15px;font-weight:700;" />
                 <label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:14px;border:2px solid #dfc092;background:#fffdf8;font-size:14px;font-weight:900;">
                   <span>⚡</span>
                   <input id="custom-wish-cost" type="number" min="10" max="500" step="10" value="40" style="width:62px;border:none;outline:none;background:transparent;font-size:15px;font-weight:900;color:var(--ink);" />
                   <span>点</span>
                 </label>
                 <button class="action-btn gold" id="btn-add-wish">➕ 添加心愿</button>
               </div>`
            : ''
        }
      </div>

      <div class="section-label">🛒 亲子奖励小超市（可用心愿点 ⚡${availPts} 点）</div>
      <div class="modal-grid">
        ${(market.catalog || [])
          .map(
            (item) => {
              const canRedeem = availPts >= item.costPoints;
              return `
          <div class="mini-card">
            <span class="mission-badge" style="background:${item.badgeColor || '#f59e0b'}22;color:${item.badgeColor || '#b85d00'};">${item.badge || '亲子奖励'}</span>
            <h4 style="margin:6px 0 4px;">${item.title}</h4>
            <p style="font-size:12px;color:var(--ink-soft);margin:0 0 10px;">${item.desc || ''}</p>
            <button class="action-btn ${canRedeem ? 'gold' : 'secondary'}" data-redeem="${item.id}" ${canRedeem ? '' : 'disabled'}>${canRedeem ? `⚡${item.costPoints} 点兑换` : `还差 ⚡${item.costPoints - availPts} 点`}</button>
          </div>`;
            }
          )
          .join('')}
      </div>
    `;

    const toggleGate = () => {
      this._parentGateOpen = !this._parentGateOpen;
      this.app.sound.playPop();
      this._renderHub('market');
    };
    body.querySelector('#btn-open-parent-gate')?.addEventListener('click', toggleGate);
    body.querySelector('#btn-open-parent-gate-v')?.addEventListener('click', () => {
      this._parentGateOpen = true;
      this.app.sound.playPop();
      this._renderHub('market');
    });
    body.querySelector('#btn-lock-parent')?.addEventListener('click', () => {
      this._parentUnlocked = false;
      this._parentGateOpen = false;
      this.app.sound.playPop();
      this._renderHub('market');
    });
    body.querySelectorAll('[data-pdiff]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.pdiff;
        this.app.economy.setParentDifficulty(key);
        this.app.sound.playPop();
        const meta = PARENT_DIFFICULTY_MODES[key];
        this.app.showToast(`🎚️ 已切换积分节奏：${meta?.label}（${meta?.desc}）`, 2600);
        this._renderHub('market');
      });
    });
    body.querySelectorAll('[data-pg-ans]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.pgAns === '84') {
          this._parentUnlocked = true;
          this._parentGateOpen = false;
          this.app.sound.playSuccess();
          this.app.showToast('🔓 家长管理区已解锁！');
          this._renderHub('market');
        } else {
          this.app.sound.playSoftHint();
          this.app.showToast('再算一下哦：14 × 6 = 84');
        }
      });
    });

    const catalogById = new Map((market.catalog || []).map((x) => [x.id, x]));
    body.querySelectorAll('[data-redeem]').forEach((b) => {
      b.addEventListener('click', () => {
        const item = catalogById.get(b.dataset.redeem);
        const r = this.app.economy.redeemRewardItem(item);
        if (r.ok) {
          this.app.sound.playSuccess();
          this.app.showToast('🎟️ 兑换券已生成！请爸爸妈妈在上方核销兑现~');
          this._renderHub('market');
        }
      });
    });
    body.querySelectorAll('[data-confirm-v]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = this.app.economy.confirmVoucher(b.dataset.confirmV);
        if (r?.ok) {
          this.app.sound.playVictory();
          this.app.showToast('✅ 亲子奖励已核销兑现！给努力学习的小特工点个赞！');
          this._renderHub('market');
        }
      });
    });
    body.querySelectorAll('[data-cancel-v]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = this.app.economy.cancelVoucher(b.dataset.cancelV);
        if (r?.ok) {
          this.app.sound.playPop();
          this.app.showToast('↩️ 已退回兑换点数！');
          this._renderHub('market');
        }
      });
    });
    body.querySelector('#btn-add-wish')?.addEventListener('click', () => {
      const title = body.querySelector('#custom-wish-title')?.value?.trim();
      const cost = Math.max(10, Number(body.querySelector('#custom-wish-cost')?.value || 30));
      if (!title) {
        this.app.showToast('请先输入一个亲子心愿名称哦~');
        return;
      }
      this.app.growth.addCustomReward({ title, costPoints: cost, desc: '爸爸妈妈定制的专属成长心愿！', badge: '家庭心愿' });
      this.app.sound.playSuccess();
      this.app.showToast(`🌟 已添加家庭心愿：「${title}」（⚡${cost} 点）`);
      this._renderHub('market');
    });
  }

  _fillMistakesTab(body, mistakeSummary) {
    const { unresolved, resolved, countsBySubject, enabledSubjects } = mistakeSummary;

    // Active in-place single-question mistake drill!
    const activeGrade = this.app.getActiveGrade?.() || 'grade2';
    if (this._activeMistake) {
      const m = this._activeMistake;
      const q = this.app.chapters?.resolveQuestion(activeGrade, m.subject, m.questionId) || content.getQuestionById(m.subject, m.questionId);
      const sm = constants.SUBJECT_META[m.subject];
      if (!q) {
        this._activeMistake = null;
        return this._renderHub('mistakes');
      }
      body.innerHTML = `
        <div class="mini-card" style="background:linear-gradient(180deg,#fffef8,#fff5df);padding:20px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
            <span class="mission-badge">📕 错题攻克 · ${sm?.displayName || m.subject}（独立一次答对即可消灭，奖励 🧱+1）</span>
            <button class="action-btn secondary" id="mk-back">← 返回错题本</button>
          </div>
          <div class="mission-prompt" style="margin:10px 0 16px;">${q.prompt}</div>
          <div class="mission-options">
            ${(q.options || [])
              .map(
                (o, i) => `
              <button class="opt-btn" data-mk-opt="${o.id}" data-mk-ok="${o.isCorrect ? '1' : '0'}">
                <span>${['🅰️', '🅱️', '🅲'][i] || ''}</span><span>${o.label}</span>
              </button>`
              )
              .join('')}
          </div>
          <div id="mk-fb" style="margin-top:12px;font-weight:900;font-size:16px;"></div>
          <div id="mk-actions" class="btn-row" style="margin-top:10px;"></div>
        </div>
      `;
      body.querySelector('#mk-back')?.addEventListener('click', () => {
        this._clearMistakeTimer();
        this._activeMistake = null;
        this._renderHub('mistakes');
      });
      let solved = false;
      body.querySelectorAll('[data-mk-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (solved) return;
          this._mistakeTryCount += 1;
          const isCorrect = btn.dataset.mkOk === '1';
          const attempt = {
            questionId: q.id,
            knowledgePointId: q.knowledgePointId || m.knowledgePointId || m.subject,
            selectedOptionId: btn.dataset.mkOpt,
            isCorrect,
            attemptCountOnQuestion: this._mistakeTryCount,
            responseMs: 2500,
            timestamp: Date.now(),
          };
          this.app.store.recordAttempt(m.subject, attempt, q);
          this.app.economy.recordStudyAttempt({ isCorrect, isFirstTry: this._mistakeTryCount === 1 });
          this.app.growth.syncFromStore(this.app.store);
          this.app.refreshHud();
          const fb = body.querySelector('#mk-fb');
          const act = body.querySelector('#mk-actions');
          if (isCorrect) {
            solved = true;
            btn.classList.add('correct');
            body.querySelectorAll('[data-mk-opt]').forEach((b) => { b.disabled = true; });
            if (this._mistakeTryCount === 1) {
              const bonus = this.app.economy.awardMistakeSolved(m.questionId);
              this.app.refreshHud();
              this.app.sound.playVictory();
              if (fb) {
                fb.textContent = bonus.claimed
                  ? '🎉 独立一次攻克！消灭错题奖励 🧱+1 积木币，已移入「已消灭记录」！'
                  : '🎉 独立一次攻克！这道错题已消灭！';
              }
              this._clearMistakeTimer();
              this._mistakeAutoReturnTimer = setTimeout(() => {
                if (this._currentHubTab === 'mistakes' && this._activeMistake?.questionId === m.questionId) {
                  this._activeMistake = null;
                  this._renderHub('mistakes');
                }
              }, 1150);
            } else {
              this.app.sound.playSuccess();
              if (fb) fb.textContent = '✨ 看提示答对啦！先留着再考一次，独立答对就能消灭它~';
              if (act) {
                act.innerHTML = `
                  <button class="action-btn gold" id="mk-retry">🔄 马上独立再试一次</button>
                  <button class="action-btn secondary" id="mk-back-2">← 返回错题本</button>
                `;
                act.querySelector('#mk-retry')?.addEventListener('click', () => {
                  this._mistakeTryCount = 0;
                  this._mistakeTriedWrongIds.clear();
                  this._renderHub('mistakes');
                });
                act.querySelector('#mk-back-2')?.addEventListener('click', () => {
                  this._activeMistake = null;
                  this._renderHub('mistakes');
                });
              }
            }
          } else {
            btn.classList.add('wrong', 'tried-wrong');
            btn.disabled = true;
            this.app.sound.playSoftHint();
            if (fb) fb.textContent = `💡 提示：${q.hint || '再仔细读一遍题干，看看关键条件哦~'}`;
          }
        });
      });
      return;
    }

    // Auto-reset filter back to 'all' if current filtered subject is now empty while other mistakes exist
    if (this._mistakeSubjectFilter !== 'all' && (countsBySubject[this._mistakeSubjectFilter] || 0) === 0) {
      this._mistakeSubjectFilter = 'all';
    }

    const studyStats = this.app.economy.getTodayStudyStats();
    const py = this.app.getActivePinyinSummary?.() || this.app.store.getPinyinSummary();
    const pyDraft = this.app.economy.getPinyinDraft(activeGrade);
    const pyDone = (py.completedDrillIds || []).length;
    const pyTotal = py.totalDrills || 8;

    const SUBJ_META_UI = {
      chinese: { icon: '🌳', name: '语文' },
      math:    { icon: '🧱', name: '数学' },
      english: { icon: '🗼', name: '英语' },
      science: { icon: '🔬', name: '科学' },
      pinyin:  { icon: '🔥', name: '拼音' },
    };

    let clearedChaptersTotal = 0;
    let allChaptersTotal = 0;
    const subjStripHtml = enabledSubjects.map((s) => {
      const ui = SUBJ_META_UI[s] || { icon: '📘', name: s };
      const errCnt = countsBySubject[s] || 0;
      let done = false;
      let inProg = false;
      let progTxt = '';
      if (s === 'pinyin') {
        clearedChaptersTotal += pyDone;
        allChaptersTotal += pyTotal;
        done = pyDone >= pyTotal;
        inProg = !done && (pyDone > 0 || Boolean(pyDraft));
        progTxt = done
          ? `✅ ${pyTotal}/${pyTotal}组`
          : pyDraft
            ? `${pyDone}/${pyTotal}组·${pyDraft.idx}/${pyDraft.total}字`
            : `${pyDone}/${pyTotal}组`;
      } else {
        const ov = this.app.chapters.getSubjectOverview(activeGrade, s);
        clearedChaptersTotal += ov.completedCount;
        allChaptersTotal += ov.totalChapters;
        done = ov.allCompleted;
        inProg = !done && (ov.completedCount > 0 || ov.activeProgressCurrent > 0);
        progTxt = done
          ? `🏆 ${ov.totalChapters}/${ov.totalChapters}章`
          : ov.activeProgressCurrent > 0
            ? `${ov.activeChapter?.unitTag || `第${ov.activeChapterNo}章`} ${ov.activeProgressCurrent}/${ov.activeProgressTotal}`
            : `已通${ov.completedCount}/${ov.totalChapters}章`;
      }
      return `
        <button class="mk-subj-pill ${done ? 'is-done' : inProg ? 'is-active' : ''}" data-jump-subj="${s}" title="点击直接前往${ui.name}">
          <span>${ui.icon} ${ui.name}</span>
          <strong>${progTxt}</strong>
          ${errCnt > 0 ? `<small class="mk-subj-err">错${errCnt}</small>` : ''}
        </button>`;
    }).join('');

    const filteredUnresolved = this._mistakeSubjectFilter === 'all'
      ? unresolved
      : unresolved.filter((m) => m.subject === this._mistakeSubjectFilter);

    const filterChipsHtml = unresolved.length > 0
      ? `<div class="mk-filter-row">
           <button class="chip-btn mk-filter-chip ${this._mistakeSubjectFilter === 'all' ? 'active' : ''}" data-mk-filter="all">全部 (${unresolved.length})</button>
           ${enabledSubjects
             .filter((s) => (countsBySubject[s] || 0) > 0)
             .map((s) => {
               const ui = SUBJ_META_UI[s] || { icon: '📘', name: s };
               return `<button class="chip-btn mk-filter-chip ${this._mistakeSubjectFilter === s ? 'active' : ''}" data-mk-filter="${s}">${ui.icon} ${ui.name} (${countsBySubject[s]})</button>`;
             })
             .join('')}
         </div>`
      : '';

    const nextRec = this.app._getNextRecommendedSubject?.();

    const unresolvedHtml = filteredUnresolved.length === 0
      ? `<div class="mini-card" style="text-align:center;padding:24px;">
           <div style="font-size:40px;margin-bottom:4px;">🌟</div>
           <h3 style="margin:6px 0;">太棒了！当前没有待攻克的错题！</h3>
           <p style="color:var(--ink-soft);margin:0 0 14px;font-size:14px;">以后闯关或拼拼音时只要答错，都会自动记进这里，独立答对一次就消灭还能赚 🧱+1 积木币！</p>
           ${nextRec ? `<button class="action-btn orange-mega" id="mk-go-next">🚀 继续学下一站：${nextRec.shortLabel}</button>` : ''}
         </div>`
      : `<div class="modal-grid">
           ${filteredUnresolved
             .map((m, idx) => {
               if (m.kind === 'pinyin') {
                 return `
                   <div class="mini-card mk-card mk-card-pinyin">
                     <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                       <span class="mission-badge" style="background:#ffe7d6;color:#b84300;">🔥 拼音 · 错 ${m.wrongCount || 1} 次</span>
                       <small style="color:var(--ink-soft);font-weight:800;">${m.drillTitle || '拼音特训'}</small>
                     </div>
                     <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
                       <div class="mk-hanzi-box">${m.hanzi}</div>
                       <div style="flex:1;min-width:0;">
                         <div style="font-weight:900;font-size:15px;">词语：「${m.wordContext}」</div>
                         <div style="font-size:12.5px;color:var(--ink-soft);margin-top:3px;">💡 ${m.lastClue || '注意声母、韵母和声调搭配'}</div>
                       </div>
                     </div>
                     <button class="action-btn gold" data-py-drill="${m.drillId}" data-py-item="${m.id}" style="width:100%;">🔥 立即拼读攻克 (+1🧱)</button>
                   </div>`;
               }
               const q = this.app.chapters?.resolveQuestion(activeGrade, m.subject, m.questionId) || content.getQuestionById(m.subject, m.questionId);
               const ui = SUBJ_META_UI[m.subject] || { icon: '📘', name: m.subject };
               return `
                 <div class="mini-card mk-card">
                   <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                     <span class="mission-badge" style="background:#ffe5e2;color:#b42318;">${ui.icon} ${ui.name} · 错 ${m.wrongCount || 1} 次</span>
                     ${q?.knowledgePointName ? `<small style="color:var(--ink-soft);font-weight:800;">${q.knowledgePointName}</small>` : ''}
                   </div>
                   <p style="font-weight:800;margin:6px 0 8px;font-size:15px;line-height:1.45;">${q ? q.prompt : m.questionId}</p>
                   ${q?.hint ? `<div class="mk-hint-preview">💡 易错提示：${q.hint}</div>` : ''}
                   <button class="action-btn gold" data-drill-idx="${idx}" style="width:100%;margin-top:10px;">🎯 立即重做攻克 (+1🧱)</button>
                 </div>`;
             })
             .join('')}
         </div>`;

    const resolvedSectionHtml = resolved.length > 0
      ? `<div style="margin-top:16px;">
           <button class="action-btn secondary" id="mk-toggle-resolved" style="width:100%;justify-content:space-between;">
             <span>✅ 已消灭的错题记录（共攻克 ${resolved.length} 道，棒极了！）</span>
             <span>${this._showResolvedMistakes ? '▴ 收起' : '▾ 展开查看'}</span>
           </button>
           ${
             this._showResolvedMistakes
               ? `<div class="modal-grid" style="margin-top:10px;">
                    ${resolved
                      .map((m) => {
                        if (m.kind === 'pinyin') {
                          return `
                            <div class="mini-card mk-resolved-card">
                              <span class="mission-badge" style="background:#dff9eb;color:#0f5c37;">✅ 已消灭 · 🔥 拼音</span>
                              <div style="font-weight:900;font-size:16px;margin-top:6px;">「${m.hanzi}」· ${m.wordContext}</div>
                              <small style="color:var(--ink-soft);">曾错 ${m.wrongCount || 1} 次，已独立拼对攻克！</small>
                            </div>`;
                        }
                        const q = this.app.chapters?.resolveQuestion(activeGrade, m.subject, m.questionId) || content.getQuestionById(m.subject, m.questionId);
                        const ui = SUBJ_META_UI[m.subject] || { icon: '📘', name: m.subject };
                        return `
                          <div class="mini-card mk-resolved-card">
                            <span class="mission-badge" style="background:#dff9eb;color:#0f5c37;">✅ 已消灭 · ${ui.icon} ${ui.name}</span>
                            <p style="font-weight:800;margin:6px 0 4px;font-size:14px;">${q ? q.prompt : m.questionId}</p>
                            <small style="color:var(--ink-soft);">曾错 ${m.wrongCount || 1} 次，已独立一次答对！</small>
                          </div>`;
                      })
                      .join('')}
                  </div>`
               : ''
           }
         </div>`
      : '';

    body.innerHTML = `
      <div class="mk-stats-grid">
        <div class="mk-stat-box mk-stat-study">
          <small>📚 课本章节进度</small>
          <strong>已通 ${clearedChaptersTotal}/${allChaptersTotal} 章</strong>
          <span>今日共答 ${studyStats.dailyAnswered} 题（首答对 ${studyStats.dailyFirstTryCorrect} 题）</span>
        </div>
        <div class="mk-stat-box mk-stat-err">
          <small>📕 待攻克错题</small>
          <strong>${unresolved.length} 道</strong>
          <span>独立一次答对即可消灭并赚 🧱+1</span>
        </div>
        <div class="mk-stat-box mk-stat-ok">
          <small>✅ 累计已消灭</small>
          <strong>${resolved.length} 道</strong>
          <span>错过的题都变成了真正掌握的知识！</span>
        </div>
      </div>

      <div class="mini-card" style="margin-bottom:14px;padding:10px 12px;background:#fffbf0;">
        <div style="font-size:12.5px;font-weight:900;color:var(--ink-soft);margin-bottom:8px;">🧭 目前学到哪了（点任意学科直接继续闯关）</div>
        <div class="mk-subj-strip">${subjStripHtml}</div>
      </div>

      ${filterChipsHtml}
      ${unresolvedHtml}
      ${resolvedSectionHtml}
    `;

    body.querySelectorAll('[data-jump-subj]').forEach((b) => {
      b.addEventListener('click', () => {
        const s = b.dataset.jumpSubj;
        this.close();
        this.app.openSubject(s);
      });
    });
    body.querySelector('#mk-go-next')?.addEventListener('click', () => {
      if (!nextRec) return;
      this.close();
      this.app.openSubject(nextRec.id);
    });
    body.querySelectorAll('[data-mk-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        this._mistakeSubjectFilter = b.dataset.mkFilter || 'all';
        this.app.sound.playPop();
        this._renderHub('mistakes');
      });
    });
    body.querySelectorAll('[data-drill-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        this._clearMistakeTimer();
        this._activeMistake = filteredUnresolved[Number(b.dataset.drillIdx)] || null;
        this._mistakeTryCount = 0;
        this._mistakeTriedWrongIds = new Set();
        this._renderHub('mistakes');
      });
    });
    body.querySelectorAll('[data-py-drill]').forEach((b) => {
      b.addEventListener('click', async () => {
        const drillId = b.dataset.pyDrill;
        const itemId = b.dataset.pyItem;
        this.close();
        await this.app.missionCtrl.openPinyinHub(drillId, itemId);
      });
    });
    body.querySelector('#mk-toggle-resolved')?.addEventListener('click', () => {
      this._showResolvedMistakes = !this._showResolvedMistakes;
      this.app.sound.playPop();
      this._renderHub('mistakes');
    });
  }

  _fillReadingTab(body) {
    const mission = this.app.store.getTodayMission?.('chinese') || content.getTodayMission('chinese');
    const story = mission?.chineseReading?.story;
    const compQ = story?.comprehensionQuestion;
    const alreadyClaimed = Boolean(
      mission?.missionId &&
      (this.app.store.getProfile?.()?.claimedMilestoneIds || []).includes(`${mission.missionId}:chinese_story`)
    );

    body.innerHTML = story
      ? `
        <div class="mini-card" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <h3 style="margin:0;font-size:20px;">《${story.title}》${alreadyClaimed ? ' <span class="mission-badge" style="background:#dff9eb;color:#0f5c37;">✅ 今日已领奖</span>' : ''}</h3>
            <button class="action-btn" id="rd-speak">🔊 朗读范文</button>
          </div>
          <p style="line-height:1.9;font-size:16px;margin:12px 0;">${(story.paragraphs || [story.content]).join('</p><p style="line-height:1.9;font-size:16px;margin:8px 0;">')}</p>
          ${story.writingPoint ? `<div class="mission-feedback">✍️ 写话亮点：${story.writingPoint}</div>` : ''}
        </div>
        ${
          compQ
            ? `<div class="mini-card">
                 <strong style="font-size:17px;">🌟 读完小测验：${compQ.prompt}</strong>
                 <div class="mission-options" style="margin-top:12px;">
                   ${(compQ.options || []).map((o) => `<button class="opt-btn" data-rd-ok="${o.isCorrect ? '1' : '0'}">${o.label}</button>`).join('')}
                 </div>
                 <div id="rd-fb" style="margin-top:10px;font-weight:900;font-size:16px;"></div>
               </div>`
            : ''
        }`
      : `<div class="mini-card">今日范文整理中~</div>`;

    body.querySelector('#rd-speak')?.addEventListener('click', () => {
      const txt = (story.paragraphs || [story.content || '']).join('。');
      this.app.sound.speak(txt, { lang: 'zh-CN' });
    });
    let rdDone = false;
    body.querySelectorAll('[data-rd-ok]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (rdDone) return;
        const fb = body.querySelector('#rd-fb');
        if (btn.dataset.rdOk === '1') {
          rdDone = true;
          btn.classList.add('correct');
          body.querySelectorAll('[data-rd-ok]').forEach((b) => { b.disabled = true; });
          this.app.store.claimChineseStoryReward(mission.missionId);
          this.app.growth.syncFromStore(this.app.store);
          const eco = this.app.economy.awardReadingStory(mission.missionId);
          this.app.refreshHud();
          this.app.sound.playSuccess();
          if (fb) {
            fb.textContent = eco.claimed
              ? `🎉 答对啦！阅读木屋奖励 ⭐+${eco.starsAdded} 🧱+${eco.coinsAdded}${eco.capsuleGranted ? ' + 🎁盲盒×1！' : ''}`
              : '🎉 答对啦！今天这篇阅读奖励已经领过啦，重温一遍更棒！';
          }
        } else {
          btn.classList.add('wrong', 'tried-wrong');
          btn.disabled = true;
          this.app.sound.playSoftHint();
          if (fb) fb.textContent = '💡 再读一遍刚才的范文，找找关键句子哦~';
        }
      });
    });
  }

  _fillPostcardsTab(body, postcards) {
    body.innerHTML =
      postcards.length === 0
        ? `<div class="mini-card" style="text-align:center;padding:28px;">
             <div style="font-size:40px;">📸</div>
             <p style="font-weight:800;margin:8px 0 14px;">还没有纪念明信片哦，现在就叫来无人机拍一张吧！</p>
             <button class="action-btn orange-mega" id="pc-snap-now">📸 马上拍一张</button>
           </div>`
        : `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
             <span style="font-size:14px;font-weight:800;color:var(--ink-soft);">共收藏 ${postcards.length} 张生态岛纪念明信片（最多保留最近 10 张）</span>
             <button class="action-btn gold" id="pc-snap-now" style="min-height:40px;padding:6px 14px;font-size:14px;">📸 再拍一张</button>
           </div>
           <div class="modal-grid">
             ${postcards
               .map(
                 (pc) => `
               <div class="mini-card">
                 <img class="postcard-img" src="${pc.dataUrl}" alt="${pc.caption}" />
                 <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
                   <small>${pc.date}</small>
                   <a class="action-btn" style="text-decoration:none;min-height:38px;padding:6px 12px;font-size:13px;" href="${pc.dataUrl}" download="${pc.id}.jpg">保存照片</a>
                 </div>
               </div>`
               )
               .join('')}
           </div>`;

    body.querySelector('#pc-snap-now')?.addEventListener('click', () => {
      this.close();
      if (this.app.view !== 'island') this.app.switchView('island');
      this.app.triggerPhotoDrone();
    });
  }

  _renderEyeRest() {
    let left = 20;
    this.card.innerHTML = `
      <div style="text-align:center;padding:18px 12px;">
        <div style="font-size:56px;margin-bottom:8px;">🌿👀</div>
        <h2 style="margin:0 0 8px;color:#145c34;">20 分钟小眼睛休息站</h2>
        <p style="font-size:17px;font-weight:800;color:var(--ink-soft);margin:0 0 18px;">
          小特工已经专注学习 20 分钟啦！请看看窗外绿树或远方 20 秒，眨眨眼睛放松一下~
        </p>
        <div id="eye-rest-count" style="font-size:48px;font-weight:900;color:#1ca365;margin:10px 0 20px;">20 秒</div>
        <button class="action-btn secondary" id="eye-skip">家长确认提前继续</button>
      </div>
    `;
    this.card.querySelector('#eye-skip')?.addEventListener('click', () => this.close());
    clearInterval(this._eyeTimer);
    this._eyeTimer = setInterval(() => {
      left -= 1;
      const el = this.card.querySelector('#eye-rest-count');
      if (left <= 0) {
        clearInterval(this._eyeTimer);
        if (el) el.textContent = '✨ 休息完成！';
        const btn = this.card.querySelector('#eye-skip');
        if (btn) {
          btn.textContent = '🚀 继续生态岛冒险';
          btn.className = 'action-btn orange-mega';
        }
      } else if (el) {
        el.textContent = `${left} 秒`;
      }
    }, 1000);
  }

  _renderGradeModal() {
    const grades = this.app.getAvailableGrades?.() || [];
    const activeGrade = this.app.getActiveGrade?.() || 'grade2';
    const SUBJ_NAMES = {
      chinese: '🌳 语文',
      math: '🧱 数学',
      english: '🗼 英语',
      science: '🔬 科学',
      pinyin: '🔥 拼音',
    };

    const cards = this.app.store.getHomeCards();
    const py = this.app.getActivePinyinSummary?.() || this.app.store.getPinyinSummary();
    const pyDone = (py.completedDrillIds || []).length >= (py.totalDrills || 8) ? 1 : 0;

    const getGradeProgressText = (g) => {
      if (g.id !== activeGrade) return `包含 ${g.subjects.length} 大学科 · 点击切换查看`;
      const done = cards.filter((c) => g.subjects.includes(c.subject) && (c.progressCurrent || 0) >= (c.progressTotal || 1)).length
        + (g.subjects.includes('pinyin') ? pyDone : 0);
      return `今日已完成 ${done}/${g.subjects.length} 站`;
    };

    this.card.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 style="margin:0;">🎓 选择学习年级</h2>
          <p style="margin:4px 0 0;font-size:14px;color:var(--ink-soft);font-weight:700;">
            二年级与四年级学习进度与错题本完全隔离，⭐星光、🧱积木与 3D 换装小屋全年级共享！
          </p>
        </div>
        <button class="action-btn secondary" id="md-close">✕ 关闭</button>
      </div>
      <div class="grade-modal-grid">
        ${grades.map((g) => {
          const isActive = g.id === activeGrade;
          const tags = (g.subjects || []).map((s) => `<span class="grade-subj-tag">${SUBJ_NAMES[s] || s}</span>`).join('');
          return `
            <button class="grade-card ${g.id} ${isActive ? 'active' : ''}" data-pick-grade="${g.id}">
              <div class="grade-card-head">
                <span class="grade-card-title">${g.icon || (g.id === 'grade4' ? '🚀' : '🎒')} ${g.label || g.shortLabel}</span>
                <span class="grade-status-pill">${isActive ? '✅ 当前激活' : '切换至此年级'}</span>
              </div>
              <div style="font-size:13.5px;color:var(--ink-soft);font-weight:700;line-height:1.45;">
                ${g.desc || ''}
              </div>
              <div class="grade-subj-tags">${tags}</div>
              <div style="font-size:13px;font-weight:900;color:#78532b;margin-top:2px;">
                📊 ${getGradeProgressText(g)}
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    this.card.querySelector('#md-close')?.addEventListener('click', () => this.close());
    this.card.querySelectorAll('[data-pick-grade]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const picked = btn.dataset.pickGrade;
        this.app.sound?.playPop?.();
        this.close();
        if (picked !== activeGrade) {
          await this.app.setActiveGrade(picked);
        }
      });
    });
  }

  _renderInstallGuideModal() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);

    const stepsHtml = isIOS
      ? `
        <div class="mini-card" style="background:linear-gradient(180deg,#f5fbff,#e8f5ff);border-color:#93c5fd;">
          <h3 style="margin:0 0 10px;font-size:17px;">🍎 iPad / iPhone 2 步添加到桌面</h3>
          <ol style="margin:0;padding-left:20px;line-height:1.9;font-size:15px;font-weight:800;">
            <li>点 Safari 浏览器顶部的 <strong>「分享」按钮（方框带向上箭头 ⬆️）</strong></li>
            <li>往下滑找到并点 <strong>「添加到主屏幕」</strong> → 点右上角 <strong>「添加」</strong></li>
          </ol>
        </div>`
      : `
        <div class="mini-card" style="background:linear-gradient(180deg,#f5fbff,#e8f5ff);border-color:#93c5fd;margin-bottom:12px;">
          <h3 style="margin:0 0 10px;font-size:17px;">📱 安卓 / 荣耀平板 2 步装到桌面</h3>
          <ol style="margin:0;padding-left:20px;line-height:1.9;font-size:15px;font-weight:800;">
            <li>点浏览器右上角或底部的菜单 <strong>「⋮」/「⋯」/「≡」</strong></li>
            <li>选择 <strong>「安装应用」</strong> 或 <strong>「添加到桌面 / 主屏幕」</strong> → 点确认</li>
          </ol>
        </div>
        <div class="mini-card" style="background:#fff7e3;border-color:#f0c975;">
          <strong style="display:block;margin-bottom:6px;font-size:14.5px;color:#783c00;">💡 荣耀 / 华为平板小贴士</strong>
          <div style="font-size:13.5px;line-height:1.7;color:var(--ink-soft);font-weight:700;">
            • 如果点完桌面没出现图标，去系统 <strong>「设置 → 应用管理 → 当前浏览器 → 权限」</strong> 打开 <strong>「创建桌面快捷方式」</strong> 再试一次即可。<br/>
            • 想要<strong>全屏无地址栏</strong>的 App 体验，推荐在应用市场装一个 <strong>Edge</strong> 或 <strong>Chrome</strong> 浏览器打开本页面再点「装到桌面」。
          </div>
        </div>`;

    this.card.innerHTML = `
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="./icon-192.png" alt="积木特工队图标" style="width:48px;height:48px;border-radius:12px;border:2px solid #e5cca8;" />
          <div>
            <h2 style="margin:0;">📲 把小黄鸭装到桌面</h2>
            <div style="font-size:13.5px;color:var(--ink-soft);font-weight:700;">添加后点桌面图标就能像 App 一样一键进岛，进度自动保存！</div>
          </div>
        </div>
        <button class="action-btn secondary" id="md-close">✕ 关闭</button>
      </div>
      ${stepsHtml}
      <div style="margin-top:14px;text-align:right;">
        <button class="action-btn" id="md-ok">知道了，马上去添加</button>
      </div>
    `;
    this.card.querySelector('#md-close')?.addEventListener('click', () => this.close());
    this.card.querySelector('#md-ok')?.addEventListener('click', () => this.close());
  }
}
