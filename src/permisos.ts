import type { MongoClient } from "mongodb";

const perfiles = {
  render: ["canasta_render_lectura", "read"],
  actions: ["canasta_actions", "readWrite"],
  local: ["canasta_local", "readWrite"]
} as const;
type Perfil = keyof typeof perfiles;
type Identidad = {
  authenticatedUsers?: {user:string}[];
  authenticatedUserRoles?: {db:string;role:string}[];
};

export function perfilValido(info:Identidad | undefined,perfil:Perfil) {
  const [usuario,rol]=perfiles[perfil];
  const roles=info?.authenticatedUserRoles;
  return info?.authenticatedUsers?.length===1 && info.authenticatedUsers[0]?.user===usuario &&
    !!roles?.some(r=>r.db==="canasta_biobio"&&r.role===rol) &&
    (roles.length===1 || (perfil==="render" && roles.length===2 &&
      roles.some(r=>r.db==="canasta_revisiones"&&r.role==="readWrite")));
}

export async function verificarPerfil(cliente:MongoClient,perfil:Perfil) {
  const db=cliente.db("canasta_biobio");
  const estado=await db.command({connectionStatus:1});
  if(!perfilValido(estado["authInfo"],perfil))throw Error("Perfil de MongoDB incorrecto");
  await db.collection("observaciones").findOne({},{projection:{_id:1}});
}
