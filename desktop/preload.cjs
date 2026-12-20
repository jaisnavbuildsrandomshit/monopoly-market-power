// Tells the game it is running as the desktop app (it then defaults to the heaviest graphics tier).
const { contextBridge } = require('electron');

const arg = process.argv.find((a) => a.startsWith('--market-power-version='));
contextBridge.exposeInMainWorld('marketPowerDesktop', {
  version: arg ? arg.split('=')[1] : 'desktop',
  platform: process.platform,
});
