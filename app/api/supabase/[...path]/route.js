import { NextResponse } from 'next/server';

export async function POST(request, { params }) {
  const { path } = params;
  const supabaseUrl = `https://zdpglapdbnelmepsrmo.supabase.co/${path.join('/')}`;

  const headers = new Headers(request.headers);
  headers.delete('host'); 

  const response = await fetch(supabaseUrl, {
    method: 'POST',
    headers: headers,
    body: request.body,
  });

  return new NextResponse(response.body, {
    status: response.status,
    headers: response.headers,
  });
}
