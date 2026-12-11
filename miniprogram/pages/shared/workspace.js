const HERO_PORTRAITS = Object.freeze({
  duck: '/assets/art/lego/lego_duck_aim.png',
  capybara: '/assets/art/lego/lego_capybara_aim.png',
});

function getStore() {
  return getApp().globalData.workspaceStore;
}

function navigate(page, params = {}, options = {}) {
  const query = Object.entries(params)
    .map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value))
    .join('&');
  wx.navigateTo({ url: '/pages/' + page + '/index' + (query ? '?' + query : ''), ...options });
}

function returnHome() {
  wx.reLaunch({ url: '/pages/home/index' });
}

function displayOptions(options) {
  return options.map(({ id, label }) => ({ id, label }));
}

module.exports = { HERO_PORTRAITS, getStore, navigate, returnHome, displayOptions };
