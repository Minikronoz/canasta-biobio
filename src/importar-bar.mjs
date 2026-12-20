import {chromium} from "playwright";
import {load} from "cheerio";
import {mkdirSync,writeFileSync,renameSync} from "node:fs";
import {setTimeout as pausa} from "node:timers/promises";

const dia=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago"}).format(new Date());
const monto=s=>/^\$\s*[\d.]+$/.test(s)?Number(s.replace(/\D/g,"")):0;
const limpio=s=>s.replace(/\s+/g," ").trim();
mkdirSync(".bar",{recursive:true});
async function guardar(id,leer){
  if(process.argv[2]&&process.argv[2]!==id)return;
  const captura=new Date();
  const filas=new Map();
  try{
    await leer((nombre,tipo,precio,url)=>{
      nombre=limpio(nombre);
      if(!nombre||!Number.isSafeInteger(precio)||precio<100||precio>5000000||!url.startsWith("https://"))return;
      filas.set(tipo+"|"+nombre,{nombre,tipo,precio,url,observadoEn:dia});
    });
    if(!filas.size)throw Error("Sin fichas verificables");
    const ruta=".bar/"+id+".json";
    writeFileSync(ruta+".tmp",JSON.stringify({fuente:id,sucursal:id==="liquidos"?"rengo-769":null,captura,filas:[...filas.values()]}));
    renameSync(ruta+".tmp",ruta);
    console.log(id,filas.size,dia);
  }catch(e){console.error(id,e.message.slice(0,180));process.exitCode=1}
}
async function kamadi(add){
  for(const tipo of ["gin","ron","whisky","vodka","tequila","pisco","brandy","cognac","jerez","espumantes","cervezas","vinos"]){
    const base="https://www.kamadi.cl/productos/"+tipo;
    for(let n=1;n<=80;n++){
      await pausa(550);
      const url=base+(n>1?"?page="+n:"");
      const r=await fetch(url,{signal:AbortSignal.timeout(18000)});
      if(!r.ok)throw Error(url+" "+r.status);
      const $=load(await r.text());
      const items=$(".product-item");
      if(!items.length&&!/0 resultados/i.test($("body").text()))throw Error("Revisar "+url);
      items.each((_,el)=>{
        const card=$(el),d=card.find(".details-wrap");
        if(card.find(".details-valid").text().trim()||d.find("span").length!==1||/agotado/i.test(card.text()))return;
        add(d.find("b").text(),tipo,monto(d.find("span").text().trim()),url);
      });
      if(!$('a[href$="?page='+(n+1)+'"]').length)break;
      if(n===80)throw Error("Revisar paginación "+base);
    }
  }
}

async function surfista(p,add){
  const url="https://www.botilleriaelsurfista.cl/";
  await p.goto(url,{waitUntil:"domcontentloaded"});
  await p.waitForSelector(".c-section-gin .c-item-info");
  const items=await p.locator(".c-section").evaluateAll(ss=>ss.flatMap(s=>
    [...s.querySelectorAll(".c-item-info")].map(el=>[s.innerText.split("\n")[0],el.innerText.split("\n")])));
  for(const [tipo,lines] of items){
    if(!/^(gin|ron|piscos|whisky|tequilas|cervezas.*|vinos|espumantes|vodka y otros|cocktails y otros)$/i.test(tipo))continue;
    if(/agotado|gratis/i.test(lines.join(" ")))continue;
    if(/incluye|promo|pack|combo|\+/i.test(lines.join(" "))){
      if(!/cigarro|tabaco|cigarrillo/i.test(lines.join(" ")))add(lines.slice(0,-1).join(" · "),"combo",monto(lines.at(-1)),url);
      continue;
    }
    add(lines[0],tipo.toLowerCase(),monto(lines.at(-1)),url);
  }
}

async function liquidos(p,add){
  const boton=name=>p.getByRole("button",{name}).filter({visible:true}).first();
  const local=boton(/Rengo\s*·\s*Rengo 769,\s*Concepción/i);
  const cerrar=p.getByText("×",{exact:true}).filter({visible:true}).first();
  const confirmar=boton(/^Confirmar$/);
  const retiro=boton(/Retiro en tienda/i);
  async function abrir(){
    for(let i=0;i<5;i++){
      if(await cerrar.isVisible())await cerrar.click();
      if(await retiro.isVisible())return;
      // El encabezado puede conservar la comuna de despacho incluso con retiro activo.
      const ubicacion=boton(/^(Las Condes|Rengo|Concepción)$/i);
      if(await ubicacion.isVisible())await ubicacion.click({timeout:2500}).catch(()=>{});
      await p.waitForTimeout(950);
    }
    await retiro.waitFor({timeout:4000});
  }
  await p.goto("https://www.liquidos.cl/",{waitUntil:"domcontentloaded"});
  await boton(/^S[IÍ]$/i).click();
  await p.waitForTimeout(6000);
  await abrir();
  await retiro.click();
  await p.getByPlaceholder("Buscar por nombre o dirección").fill("Rengo");
  await p.getByRole("option",{name:/^Rengo, Concepción, Chile$/i}).click();
  await boton(/Rengo 769,\s*Concepción/i).click();
  await boton(/^Confirmar tienda$/).click();
  await local.waitFor();
  await confirmar.click();
  await confirmar.waitFor({state:"hidden"});
  await p.waitForTimeout(1600);

  for(const tipo of ["licores","whiskys","piscos","espumantes","cervezas","vinos"]){
    await p.goto("https://www.liquidos.cl/categorias/"+tipo,{waitUntil:"domcontentloaded"});
    await p.waitForSelector(".product a[href*='/productos/']");
    await abrir();
    await local.waitFor({timeout:7000});
    await confirmar.click();
    await confirmar.waitFor({state:"hidden"});
    await p.waitForTimeout(1200);
    await p.waitForSelector(".product a[href*='/productos/']");
    const total=Number((await p.getByText(/productos encontrados/i).first().innerText({timeout:6000})).replace(/\D/g,""));
    console.log("Rengo 769 verificado",tipo,total);
    const mas=p.getByRole("button",{name:"Ver más productos",exact:true});
    for(let i=0;i<50;i++){
      await p.waitForTimeout(900);
      if(!await mas.isVisible())break;
      const n=await p.locator(".product").count();
      await mas.click({timeout:6000});
      await p.waitForFunction(n=>document.querySelectorAll(".product").length>n,n,{timeout:12000});
      if(i===49)throw Error("Revisar paginación");
    }
    const items=await p.locator(".product").evaluateAll(cards=>cards.map(c=>{
      const a=[...c.querySelectorAll("a[href*='/productos/']")].find(a=>a.innerText.trim());
      return [a?.innerText,a?.href,c.innerText.split("\n")];
    }));
    if(!total||items.length<total*0.95)throw Error("Paginación incompleta en "+tipo+" "+items.length+"/"+total);
    for(const [nombre,url,lineas] of items){
      const precios=lineas.map(monto).filter(Boolean);
      if(!nombre||!url||precios.length!==1||!lineas.includes("Agregar al carro")||/club|socio|agotado/i.test(lineas.join(" ")))continue;
      add(nombre,tipo,precios[0],url);
    }
  }
}
const tareas=[guardar("kamadi",kamadi)];
if(process.argv[2]!=="kamadi"){
  const b=await chromium.launch({channel:"chrome"});
  try{
    for(const [id,leer] of [["surfista",surfista],["liquidos",liquidos]]){
      await guardar(id,async add=>{
        const p=await b.newPage();
        try{await leer(p,add)}finally{await p.close()}
      });
    }
  }finally{await b.close()}
}
await Promise.all(tareas);
