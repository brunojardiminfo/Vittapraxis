import { NextResponse } from "next/server";
import { fazerBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Cópia de segurança semanal, chamada pelo Cron da Vercel (vercel.json).
 * A Vercel envia o CRON_SECRET no cabeçalho; sem ele a rota não responde,
 * para ninguém disparar cópias de fora.
 */
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ erro: "não autorizado" }, { status: 401 });
  }

  try {
    const resultado = await fazerBackup();
    console.log("backup ok", resultado);
    return NextResponse.json(resultado);
  } catch (e) {
    console.error("backup falhou", e);
    return NextResponse.json({ erro: "falha no backup" }, { status: 500 });
  }
}
