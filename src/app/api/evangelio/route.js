import { NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

export const revalidate = 3600;

function obtenerFechaVaticano() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(ahora);

  const year = partes.find((p) => p.type === 'year')?.value;
  const month = partes.find((p) => p.type === 'month')?.value;
  const day = partes.find((p) => p.type === 'day')?.value;

  return `${year}/${month}/${day}`;
}

function normalizarTexto(texto = '') {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extraerLecturas(html) {
  const $ = cheerio.load(html);

  let indicacionLiturgica = null;
  const primeraLectura = { cita: null, lectura: null };
  const evangelio = { cita: null, lectura: null };

  const indicacion = $('[class*="indicazioneLiturgica"], .indicazioneLiturgica');
  if (indicacion.length > 0) {
    indicacionLiturgica = indicacion.eq(0).text().trim() || null;
  }

  $('section').each((_, element) => {
    const section = $(element);
    const headingText = section.find('h1, h2, h3').first().text().trim();
    const headingNorm = normalizarTexto(headingText);

    const textosParrafos = [];
    section.find('p').each((__, p) => {
      const t = $(p).text().replace(/\s+/g, ' ').trim();
      if (t.length > 0) textosParrafos.push(t);
    });

    if (headingNorm.includes('lectura del dia') && textosParrafos.length >= 2) {
      primeraLectura.cita = textosParrafos[0] || null;
      primeraLectura.lectura = textosParrafos.slice(1).join(' ') || null;
    }

    if (headingNorm.includes('evangelio del dia') && textosParrafos.length >= 2) {
      evangelio.cita = textosParrafos[0] || null;
      evangelio.lectura = textosParrafos.slice(1).join(' ') || null;
    }
  });

  return { indicacionLiturgica, primeraLectura, evangelio };
}

export async function GET() {
  try {
    const fechaUrl = obtenerFechaVaticano();
    const url = `https://www.vaticannews.va/es/evangelio-de-hoy/${fechaUrl}.html`;

    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'es-ES,es;q=0.9',
      },
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, error: `Vatican News respondió ${response.status}`, url },
        { status: 502 }
      );
    }

    const html = await response.text();
    const lecturas = extraerLecturas(html);

    if (!lecturas.evangelio?.lectura) {
      return NextResponse.json(
        {
          success: false,
          error: 'No se encontró el Evangelio del Día en el HTML',
          fecha: fechaUrl,
          url,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      fecha: fechaUrl,
      url,
      lecturas,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error al obtener evangelio' },
      { status: 500 }
    );
  }
}