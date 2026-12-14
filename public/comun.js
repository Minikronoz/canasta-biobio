const arriba=document.getElementById("subir");
function posicion(){arriba.hidden=window.scrollY<550}
window.addEventListener("scroll",posicion,{passive:true});
posicion();
arriba.onclick=()=>{
  document.getElementById("contenido").focus({preventScroll:true});
  window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
};
for(const a of document.querySelectorAll("header nav a"))if(a.pathname===location.pathname)a.setAttribute("aria-current","page");
function reemplazarImagen(img){
  if(!(img instanceof HTMLImageElement)||img.getAttribute("src")==="/icon.svg")return;
  img.onerror=null;
  img.src="/icon.svg";
  img.alt="Imagen no disponible";
  img.classList.add("sin-foto");
}
document.addEventListener("error",e=>reemplazarImagen(e.target),true);
