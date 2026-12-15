import {PDFDocument, StandardFonts, rgb} from "/pdf-lib.js";

export async function crearPDF({nombre="Mi lista de compras",fecha, grupos, total, nota}) {
  const doc = await PDFDocument.create();
  doc.setTitle(nombre+" · Canasta Biobío");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const letras = new Set(regular.getCharacterSet());
  const limpiar = t => Array.from(t.normalize("NFC"),c=>letras.has(c.codePointAt(0))?c:" ").join("").trim();
  const verde = rgb(.07,.24,.21), tinta = rgb(.16,.22,.2), gris = rgb(.31,.39,.36);
  const menta = rgb(.9,.96,.87);
  const peso = new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"});
  let pagina, y;
  function escribir(texto,x,tamano=11,font=regular,color=tinta) {
    pagina.drawText(limpiar(texto),{x,y,size:tamano,font,color});
  }
  function derecha(texto,tamano=11,font=negrita) {
    escribir(texto,551-font.widthOfTextAtSize(texto,tamano),tamano,font,verde);
  }
  function nuevaPagina() {
    pagina = doc.addPage([595,842]);
    y=786;
    escribir("CANASTA BIOBÍO",44,11,negrita,verde);
    derecha(fecha,10,regular);
    y-=36;
    escribir(nombre,44,Math.min(24,507/negrita.widthOfTextAtSize(limpiar(nombre),1)),negrita,verde);
    y-=26;
    escribir("Gasto estimado",44,12,regular,gris);
    derecha(total==null?"Sin estimación completa":peso.format(total),15);
    y-=39;
  }
  function cabecera(grupo, continuacion=false) {
    pagina.drawRectangle({x:44,y:y-9,width:507,height:31,color:menta});
    escribir(grupo.tienda+(continuacion?" (continuación)":""),55,12,negrita,verde);
    if(grupo.subtotal!=null && !continuacion)escribir(peso.format(grupo.subtotal),541-negrita.widthOfTextAtSize(peso.format(grupo.subtotal),12),12,negrita,verde);
    y-=32;
  }
  function envolver(texto,ancho,tamano) {
    const lineas=[];
    let actual="";
    for(const c of limpiar(texto)){
      if(regular.widthOfTextAtSize(actual+c,tamano)>ancho){
        const corte=actual.lastIndexOf(" ");
        lineas.push(corte>0?actual.slice(0,corte):actual);
        actual=corte>0?actual.slice(corte+1):"";
      }
      actual+=c;
    }
    lineas.push(actual);
    return lineas;
  }
  nuevaPagina();
  for(const grupo of grupos){
    if(y<144)nuevaPagina();
    cabecera(grupo);
    for(const p of grupo.productos){
      const lineas=envolver(p.cantidad+" × "+p.nombre,385,11);
      if(y-14*(lineas.length-1)<82){nuevaPagina();cabecera(grupo,true);}
      pagina.drawRectangle({x:47,y:y-1,width:10,height:10,borderWidth:1,borderColor:gris});
      if(p.costo!=null)derecha(peso.format(p.costo),11,regular);
      for(const linea of lineas){
        if(y<82){nuevaPagina();cabecera(grupo,true);}
        escribir(linea,68);
        y-=14;
      }
      y-=12;
    }
    y-=14;
  }
  for(const [i,hoja] of doc.getPages().entries()){
    pagina=hoja;
    y=46;
    derecha((i+1)+" / "+doc.getPageCount(),9,regular);
    for(const linea of envolver(nota,440,9)){escribir(linea,44,9,regular,gris);y-=12;}
  }
  return doc.save();
}
