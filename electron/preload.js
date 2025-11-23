const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
    // Expose APIs here if needed
    // example: sendNotification: (msg) => ipcRenderer.send('notify', msg)
});
