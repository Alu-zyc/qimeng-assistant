const {contextBridge,ipcRenderer,webUtils}=require('electron');
contextBridge.exposeInMainWorld('qm',{
  run:(op,data={})=>ipcRenderer.invoke('qm',op,data),
  drop:files=>Array.from(files,x=>webUtils.getPathForFile(x)).filter(Boolean),
  progress:fn=>ipcRenderer.on('progress',(_,line)=>fn(line))
});
