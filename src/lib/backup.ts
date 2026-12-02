import { gzipSync } from "node:zlib";
import { Prisma } from "@prisma/client";
import { del, list, put } from "@vercel/blob";
import { db } from "@/lib/db";

/** Quantas cópias semanais ficam guardadas (12 = cerca de 3 meses) */
const MANTER = 12;
const PASTA = "backups/";

type Delegado = { findMany: () => Promise<unknown[]> };

/**
 * Exporta todas as tabelas do banco num único JSON.
 *
 * Percorre os modelos do schema em vez de uma lista fixa, para que uma tabela
 * nova entre na cópia sem ninguém lembrar de mexer aqui. Bytes (as imagens
 * enviadas pelo admin) vão em base64 e datas em ISO, então o arquivo é texto
 * aberto e legível por qualquer ferramenta.
 */
export async function exportarDados() {
  const tabelas: Record<string, unknown[]> = {};
  for (const modelo of Prisma.dmmf.datamodel.models) {
    const chave = modelo.name[0].toLowerCase() + modelo.name.slice(1);
    const delegado = (db as unknown as Record<string, Delegado>)[chave];
    tabelas[modelo.name] = await delegado.findMany();
  }
  return {
    geradoEm: new Date().toISOString(),
    tabelas,
  };
}

function serializar(dados: unknown) {
  return JSON.stringify(dados, (_, v) =>
    v instanceof Uint8Array ? { base64: Buffer.from(v).toString("base64") } : v
  );
}

/**
 * Gera a cópia, guarda no Blob privado e apaga as mais antigas.
 * Devolve o nome do arquivo e o tamanho, para o log do cron.
 */
export async function fazerBackup() {
  const dados = await exportarDados();
  const conteudo = gzipSync(serializar(dados));
  const nome = `${PASTA}vitapraxis-${dados.geradoEm.slice(0, 10)}.json.gz`;

  await put(nome, conteudo, {
    access: "private",
    contentType: "application/gzip",
    addRandomSuffix: false,
    allowOverwrite: true,
  });

  const { blobs } = await list({ prefix: PASTA });
  const antigos = blobs
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
    .slice(MANTER);
  if (antigos.length > 0) await del(antigos.map((b) => b.url));

  const registros = Object.values(dados.tabelas).reduce((s, t) => s + t.length, 0);
  return { nome, bytes: conteudo.length, registros, apagados: antigos.length };
}
