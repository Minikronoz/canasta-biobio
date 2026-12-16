const cadenas={
  jumbo:["Jumbo","https://www.jumbo.cl/"],
  "santa-isabel":["Santa Isabel","https://www.santaisabel.cl/"],
  unimarc:["Unimarc","https://www.unimarc.cl/"],
  alvi:["Alvi","https://www.alvi.cl/"],
  acuenta:["aCuenta","https://www.acuenta.cl/"],
  lider:["Líder","https://www.lider.cl/"],
  tottus:["Tottus","https://www.tottus.cl/"]
};
const cadena=o=>o.replace(/-web$/,"");
function crear(tag,texto){
  const n=document.createElement(tag);
  if(texto)n.textContent=texto;
  return n;
}
async function cargarDirectorio(){
  const respuesta=await fetch("/api/tiendas");
  if(!respuesta.ok)throw Error();
  const {hoy,canales}=await respuesta.json();
  const fecha=d=>d.split("-").reverse().join("/");
  const cantidad=n=>n.toLocaleString("es-CL");
  const lista=document.querySelector("#supermercados");
  for(const [clave,[nombre,url]] of Object.entries(cadenas)){
    const grupo=canales.filter(c=>cadena(c.origen)===clave);
    if(!grupo.length)continue;
    const ficha=crear("article"),titulo=crear("div"),oficial=crear("a","Sitio oficial ↗");
    oficial.href=url;
    oficial.target="_blank";oficial.rel="noopener";oficial.setAttribute("aria-label","Sitio oficial de "+nombre+" (nueva pestaña)");
    titulo.className="linea";
    titulo.append(crear("h2",nombre),oficial);
    ficha.dataset.cadena=clave;
    ficha.append(titulo);
    for(const c of grupo){
      const zona=crear("div"),ver=crear("a","Ver precios →");
      zona.className="canal";
      ver.setAttribute("aria-label","Ver precios de "+nombre);
      ver.href="/?catalogo=1&disponible=1&tiendas="+c.origen;
      if(clave==="alvi")zona.append(crear("small","Precio regular por unidad, sin descuentos de socio ni por volumen."));
      const actualizado=c.ultima?"Última lectura · "+fecha(c.ultima):"Sin lecturas";
      const estado=crear("small",actualizado);
      if(c.ultima!==hoy)estado.className="pendiente";
      const progreso=crear("progress");
      progreso.max=Math.max(c.conPrecio,1);
      progreso.value=c.delDia;
      progreso.setAttribute("aria-label","Precios actualizados hoy en "+nombre);
      const faltan=c.conPrecio-c.delDia;
      zona.append(crear("p",cantidad(c.delDia)+" productos con precio de hoy"),progreso,
        crear("small",cantidad(c.conPrecio)+" con precio registrado"+(faltan?" · "+cantidad(faltan)+" de días anteriores":"")),estado,ver);
      if(clave==="alvi"){
        const volumen=crear("a","Compras al por mayor →");
        volumen.href="/mayorista";
        zona.append(volumen);
      }
      const detalle=crear("details");
      const nombres={"snacks":"Dulces y snacks","bebe":"Bebé y juegos","hogar":"Hogar y tecnología","huevos":"Huevos y mantequillas","postres":"Postres","preparados":"Comidas preparadas","vegetales":"Alternativas vegetales","refrigerados":"Refrigerados",despensa:"Despensa",bebidas:"Bebidas y botillería",frutas:"Frutas y verduras",panaderia:"Panadería",lacteos:"Lácteos",refrescos:"Bebidas",botilleria:"Botillería",higiene:"Higiene personal"};
      const filas=Object.entries(c.cobertura??{}).sort(([a],[b])=>a.localeCompare(b,"es"));
      detalle.append(crear("summary","Actualización por categoría ("+filas.length+")"));
      for(const [categoria,r] of filas){
        const nombre=nombres[categoria]??categoria[0].toUpperCase()+categoria.slice(1);
        detalle.append(crear("p",nombre+" · "+cantidad(r.hoy)+" de "+cantidad(r.precios)+" hoy"));
      }
      if(filas.length)zona.append(detalle);
      ficha.append(zona);
    }
    lista.append(ficha);
  }
  document.querySelector("#estado-red").textContent="Actualización al "+fecha(hoy)+" · Los precios web no confirman disponibilidad en tu sucursal.";
}
cargarDirectorio().catch(()=>document.querySelector("#estado-red").textContent="No se pudieron consultar las tiendas. Recarga la página para intentarlo otra vez.");
