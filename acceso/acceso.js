const enlace=location.hash.slice(1);
history.replaceState(null,"","/monitor/entrar");
const aviso=document.querySelector("#aviso"),codigo=document.querySelector("#codigo"),enviar=document.querySelector("#enviar");
if(enlace){
  document.querySelector("#ayuda").textContent="Vincula este navegador con el código de Canasta Biobío de tu app de autenticación. Usa una pestaña normal para conservar el acceso.";
  enviar.textContent="Vincular y entrar";
}
document.querySelector("form").onsubmit=async e=>{
  e.preventDefault();
  enviar.disabled=true;
  aviso.textContent="Verificando…";
  try{
    const r=await fetch("/monitor/entrar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({codigo:codigo.value,enlace})});
    if(r.status===204){location.replace("/monitor/");return}
    aviso.textContent=r.status===429?"Demasiados intentos. Espera unos minutos.":r.status===503?"Servicio temporalmente no disponible.":"No se pudo entrar. Usa un código nuevo y comprueba la vinculación.";
  }catch{aviso.textContent="Revisa tu conexión e inténtalo de nuevo."}
  codigo.value="";enviar.disabled=false;codigo.focus();
};
