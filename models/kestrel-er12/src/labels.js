export const tools={home:'复位',camera:'视角',materials:'材质',motion:'运动控制',explode:'分解装配',layers:'独立查看',theme:'切换灯光',full:'全屏',close:'关闭',play:'播放',pause:'暂停'}
export const shots={hero:'总览',side:'正视',reverse:'背面',scope_rail:'光学镜架',lens:'物镜特写',coils:'能量线圈',picatinny:'导轨',receiver:'机身',muzzle:'前端',bipod:'折叠支架',grip:'握柄',stock:'后托'}
export const shades={pbr_clean:'金属',clay:'灰模',zebra:'反射条纹',matcap:'表面光照'}
export const movements={scopeCapsOpen:'镜盖开合',zoomRing:'变焦环',cheekRiser:'托板高度',boltCycle:'滑块行程',triggerPull:'控制行程',magDrop:'电池下移',bipodDeploy:'支架展开'}
export const rooms=['机身','控制件','导轨','护板','能量线圈','前端组件','电池组','折叠支架','展示底座','光学镜组','悬臂镜座','握柄','后托','紧固件']
export const labels=[tools,shots,shades,movements,rooms].flatMap(group=>Object.values(group)).join('')+'整机0123456789.% mm°'
