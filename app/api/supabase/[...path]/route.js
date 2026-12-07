import { NextResponse } from 'next/server';

export async function POST(request, { params }) {
  try {
    const { path } = params;
    const supabaseUrl = `https://zdpglapdbnelmepsrmo.supabase.co/${path.join('/')}`;

    // Clonamos las cabeceras y eliminamos las que pueden causar conflictos
    const headers = new Headers(request.headers);
    headers.delete('host');
    headers.delete('connection');

    // Reenviamos la petición usando streaming para no romper el body
    const response = await fetch(supabaseUrl, {
      method: 'POST',
      headers: headers,
      body: request.body,
      duplex: 'half', // Necesario para transmitir ReadableStream
    });

    // Devolvemos la respuesta de Supabase tal cual
    return new NextResponse(response.body, {
      status: response.status,
      headers: response.headers,
    });
  } catch (error) {
    console.error('Error en el proxy de Supabase:', error);
    return new NextResponse(JSON.stringify({ error: 'Error interno del proxy' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
