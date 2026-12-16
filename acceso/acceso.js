const password=document.querySelector("#password");
history.replaceState(null,"","/monitor/entrar");
const aviso=document.querySelector("#aviso"),codigo=document.querySelector("#codigo"),enviar=document.querySelector("#enviar");
document.querySelector("form").onsubmit=async e=>{
  e.preventDefault();
  enviar.disabled=true;
  aviso.textContent="Verificando…";
  try{
    const r=await fetch("/monitor/entrar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({codigo:codigo.value,password:password.value})});
    if(r.status===204){location.replace("/monitor/");return}
    aviso.textContent=r.status===429?"Demasiados intentos. Espera unos minutos.":r.status===503?"Acceso pendiente de configuración o servicio no disponible.":"Revisa la contraseña y usa un código nuevo. Cada código sirve una sola vez.";
  }catch{aviso.textContent="Revisa tu conexión e inténtalo de nuevo."}
  codigo.value="";enviar.disabled=false;codigo.focus();
};
