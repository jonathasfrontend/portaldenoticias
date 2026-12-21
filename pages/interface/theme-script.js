export const THEME_INLINE_SCRIPT =
  "(function(){try{var m=localStorage.getItem('colorMode'),h=document.documentElement,q=m==='dark'||m==='night',a=m==='auto'?(window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)').matches:!1):q;a?(h.classList.add('dark'),h.style.colorScheme='dark'):(h.classList.remove('dark'),h.style.colorScheme='light')}catch(e){}})()";
