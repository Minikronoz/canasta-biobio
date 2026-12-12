const calendario=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"});
export const diaChile=(fecha:Date)=>calendario.format(fecha);

// Los registros anteriores a la vista diaria conservan observadoEn con hora.
export const fechaLocal={$ifNull:["$dia",{$dateToString:{date:"$observadoEn",format:"%Y-%m-%d",timezone:"America/Santiago"}}]};
export const porDia=[
  {$sort:{dia:1,observadoEn:1,_id:1} as const},
  {$group:{_id:{id:"$productoId",dia:fechaLocal},precio:{$last:"$precioCLP"},estado:{$last:"$disponibilidad"}}}
];
export const indiceDiario={productoId:1,alcance:1,sucursalId:1,dia:1} as const;
export const opcionesDiarias={unique:true,partialFilterExpression:{dia:{$exists:true}}};
