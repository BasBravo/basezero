import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { getArticle, getArticleSlugs } from '@/features/articles/lib/articles';
import { getCaseStudy, getCaseStudySlugs } from '@/features/case-studies/lib/case-studies';
import { OG_FLOWER_ROWS } from '@/features/seo/lib/og-flower';
import { authorName } from '@/features/seo/lib/site';
import { routing } from '@/i18n/routing';

export const dynamic = 'force-static';
export const dynamicParams = false;

const SIZE = { width: 1200, height: 630 };
/** How far the corner notes and the logo sit from the edges. */
const EDGE = 44;

/**
 * One social image per page that is shared, at /og/<locale>/<name>.png: the
 * home, the projects and about pages, the articles index, every article and
 * every case study (`caso-<slug>`).
 */
export function generateStaticParams() {
    return routing.locales.flatMap(locale => [
        { locale, file: 'home.png' },
        { locale, file: 'proyectos.png' },
        { locale, file: 'sobre-mi.png' },
        ...(getArticleSlugs(locale).length > 0 ? [{ locale, file: 'articulos.png' }] : []),
        ...getArticleSlugs(locale).map(slug => ({ locale, file: `${slug}.png` })),
        ...getCaseStudySlugs(locale).map(slug => ({ locale, file: `caso-${slug}.png` })),
    ]);
}

const fonts = async () => {
    const dir = path.join(process.cwd(), 'features', 'seo', 'fonts');
    const [bold, regular] = await Promise.all([readFile(path.join(dir, 'SchibstedGrotesk-Bold.woff')), readFile(path.join(dir, 'SchibstedGrotesk-Regular.woff'))]);
    return [
        { name: 'Schibsted Grotesk', data: bold, weight: 700 as const, style: 'normal' as const },
        { name: 'Schibsted Grotesk', data: regular, weight: 400 as const, style: 'normal' as const },
    ];
};

/** The flower's grid: one cell per glyph, the same size as in the home's field at this scale. */
const CELL = { width: 9, height: 12 };
/** Where the flower stands: on the right, clear of the corner notes, its stem running off the foot. */
const FLOWER_LEFT = 408;
const FLOWER_TOP = -4;
/** The field's glyph ramp, sparse to dense; the denser a glyph, the brighter its cell. */
const RAMP = " .',:;-~=+*icvoxzsaeuO0Q8%#&@";
const DIMMEST = RAMP.indexOf('c');
const BRIGHTEST = RAMP.indexOf('O');

/** A glyph's colour: dim ink for the sparse ones up to the paper itself for the densest, as on the dark field. */
function glyphColor(glyph: string) {
    const through = Math.min(1, Math.max(0, (RAMP.indexOf(glyph) - DIMMEST) / (BRIGHTEST - DIMMEST)));
    const mix = (from: number, to: number) => Math.round(from + (to - from) * through ** 0.65);
    return `rgb(${mix(118, 242)},${mix(116, 238)},${mix(110, 230)})`;
}

/** The last frame of the home's flower in full bloom, set in ASCII glyphs. */
function Flower() {
    const glyphs = OG_FLOWER_ROWS.flatMap((row, rowIndex) =>
        [...row].flatMap((glyph, column) =>
            glyph === ' '
                ? []
                : [
                      <div
                          key={`${rowIndex}-${column}`}
                          style={{
                              position: 'absolute',
                              top: rowIndex * CELL.height,
                              left: column * CELL.width,
                              display: 'flex',
                              justifyContent: 'center',
                              width: CELL.width,
                              fontSize: 12,
                              lineHeight: 1,
                              color: glyphColor(glyph),
                          }}
                      >
                          {glyph}
                      </div>,
                  ],
        ),
    );
    return <div style={{ position: 'absolute', top: FLOWER_TOP, left: FLOWER_LEFT, display: 'flex', width: 880, height: 830 }}>{glyphs}</div>;
}

const logo = async () => {
    const svg = await readFile(path.join(process.cwd(), 'public', 'logotipo.svg'), 'utf8');
    return `data:image/svg+xml;base64,${Buffer.from(svg.replaceAll('fill="#232323"', 'fill="#f2eee6"')).toString('base64')}`;
};

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; file: string }> }) {
    const { locale, file } = await params;
    const name = file.replace(/\.png$/, '');
    const exists =
        ['home', 'proyectos', 'sobre-mi'].includes(name) ||
        (name === 'articulos' && getArticleSlugs(locale).length > 0) ||
        (name.startsWith('caso-') && Boolean(getCaseStudy(locale, name.slice('caso-'.length)))) ||
        Boolean(getArticle(locale, name));
    if (!exists) return new Response('Not found', { status: 404 });

    /** Small notes in the four corners, the same on every page and in both languages: who, what and where. */
    const corners = {
        topLeft: 'Independent digital product studio',
        topRight: 'MVPs · SaaS · AI-first',
        bottomLeft: `${authorName} · Design & code`,
        bottomRight: 'basezero.dev',
    };
    const note = { position: 'absolute', display: 'flex', color: '#8f8e88', fontSize: 14, letterSpacing: 2.2, textTransform: 'uppercase' } as const;

    const [logoSrc, fontList] = await Promise.all([logo(), fonts()]);
    return new ImageResponse(
        (
            <div style={{ position: 'relative', display: 'flex', width: '100%', height: '100%', background: '#232323', fontFamily: 'Schibsted Grotesk' }}>
                <Flower />
                {/* eslint-disable-next-line @next/next/no-img-element -- rendered by ImageResponse, not the page */}
                <img src={logoSrc} width={300} height={53} alt="Basezero" style={{ position: 'absolute', top: (SIZE.height - 53) / 2, left: EDGE }} />
                <div style={{ ...note, top: EDGE, left: EDGE }}>{corners.topLeft}</div>
                <div style={{ ...note, top: EDGE, right: EDGE }}>{corners.topRight}</div>
                <div style={{ ...note, bottom: EDGE, left: EDGE }}>{corners.bottomLeft}</div>
                <div style={{ ...note, bottom: EDGE, right: EDGE }}>{corners.bottomRight}</div>
            </div>
        ),
        { ...SIZE, fonts: fontList },
    );
}
