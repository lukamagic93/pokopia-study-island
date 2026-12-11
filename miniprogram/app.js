/**
 * 微信小程序入口 App Bootstrap
 * 初始化全局共享的 workspaceStore（绑定 wx.StorageSync 持久化适配器）。
 */

const { createWxStorageAdapter } = require('./core/storage/storageAdapter');
const { createWorkspaceStore } = require('./core/store/workspaceStore');
const contentRegistry = require('./content/index');

App({
  globalData: {
    /** @type {ReturnType<typeof createWorkspaceStore> | null} */
    workspaceStore: null,
  },

  onLaunch() {
    this.globalData.workspaceStore = createWorkspaceStore({
      storage: createWxStorageAdapter(),
      contentProvider: contentRegistry,
    });
  },
});
