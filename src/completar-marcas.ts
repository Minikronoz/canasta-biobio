import {MongoClient} from "mongodb";
import {load} from "cheerio/slim";
import {diaChile} from "./dia.js";
import {setTimeout as esperar} from "node:timers/promises";

async function completar(){
  const db=new MongoClient(process.env.MONGODB_URI!);
  try{
    const base=db.db("canasta_biobio"),productos=base.collection("productos");
    const dia=diaChile(new Date());
    const ids=await base.collection("observaciones").distinct("productoId",{dia,alcance:"web",sucursalId:null,fuente:/^https:\/\/www\.acuenta\.cl\//});
    const filtro={cadena:"acuenta",marca:{$in:[null,""]}};
    const pendientes=await productos.find({...filtro,_id:{$in:ids}},{projection:{url:1}}).limit(150).toArray();
    let confirmadas=0,actualizadas=0,sinDeclarar=0;
    const marcas=new Set<string>();
    const fin=Date.now()+300000;
    for(const p of pendientes){
      if(Date.now()>=fin)break;
      const url=String(p["url"]);
      const sku=url.match(/^https:\/\/www\.acuenta\.cl\/p\/[\w%-]+-(\d+)$/)?.[1];
      if(!sku)continue;
      await esperar(650);
      let marca="",identificada=false;
      try{
        const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(12000)});
        if([401,403,429].includes(r.status)){console.warn("::warning::Consulta de marcas pausada por la tienda");break}
        if(!r.ok)continue;
        const $=load(await r.text());
        for(const script of $('script[type="application/ld+json"]').toArray()){
          const dato=JSON.parse($(script).text());
          if(dato["@type"]!=="Product"||String(dato.sku)!==sku||typeof dato.url!=="string"||new URL(dato.url,url).href!==url)continue;
          identificada=true;
          if(typeof dato.brand?.name==="string")marca=dato.brand.name.trim().replace(/\s+/g," ");
        }
      }catch{continue}
      if(identificada&&!marca)sinDeclarar++;
      if(!/\p{L}/u.test(marca)||marca.length>80||/^(sin marca|generico|genérico|n\/a|null|undefined|no aplica)$/i.test(marca))continue;
      confirmadas++;marcas.add(marca);
      if(process.argv.includes("--guardar")){
        const resultado=await productos.updateOne({...filtro,_id:p._id,url},{$set:{marca}});
        actualizadas+=resultado.modifiedCount;
      }
    }
    console.log({dia,pendientes:pendientes.length,confirmadas,actualizadas,sinDeclarar});
    if(!process.argv.includes("--guardar"))console.log([...marcas]);
    if(confirmadas<pendientes.length)console.warn("::warning::Quedan fichas sin marca verificable en aCuenta");
  }finally{await db.close()}
}
completar().catch(()=>{console.error("Falló la revisión de marcas");process.exitCode=1});
