const { getStore, HERO_PORTRAITS } = require('../shared/workspace');

const GEAR_PORTRAITS = Object.freeze({
  head_sun_cap: '/assets/art/lego/lego_gear_cap.png',
  eyes_orange_goggles: '/assets/art/lego/lego_gear_goggles.png',
  back_brick_pack: '/assets/art/lego/lego_gear_backpack.png',
});

Page({
  data: {
    profile: null,
    heroes: [],
    gear: [],
    message: '',
  },

  onShow() {
    this._store = getStore();
    this.refresh();
  },

  refresh(message = '') {
    this.setData({
      profile: this._store.getProfile(),
      heroes: this._store.getCharacterCatalog().filter((hero) => hero.playable && hero.unlocked)
        .map((hero) => ({ ...hero, portrait: HERO_PORTRAITS[hero.id] })),
      gear: this._store.getGearCatalog().map((item) => ({ ...item, portrait: GEAR_PORTRAITS[item.id] || '' })),
      message,
    });
  },

  switchHero(event) {
    const result = this._store.setActiveCharacter(event.currentTarget.dataset.hero);
    if (result.ok) this.refresh('已切换出战主角。');
  },

  useGear(event) {
    const item = this._store.getGearCatalog().find((gear) => gear.id === event.currentTarget.dataset.gear);
    if (!item || item.equipped) return;
    if (!item.unlocked) {
      const { ok } = this._store.unlockGear(item.id);
      this.refresh(ok ? '已解锁，可以穿戴了。' : '星星或零件还不够。');
    } else {
      const { ok } = this._store.equipGear(item.id);
      this.refresh(ok ? '已穿戴 ' + item.name + '。' : '暂时无法穿戴，请再试一次。');
    }
  },
});
