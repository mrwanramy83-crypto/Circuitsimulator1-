const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('maroDesktop', {
  isDesktop: true,
  platform: process.platform,
});
