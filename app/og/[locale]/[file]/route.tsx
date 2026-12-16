import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { getTranslations } from 'next-intl/server';
import { getArticle, getArticleSlugs } from '@/features/articles/lib/articles';
import { getCaseStudy, getCaseStudySlugs } from '@/features/case-studies/lib/case-studies';
import { authorName } from '@/features/seo/lib/site';
import { routing } from '@/i18n/routing';

export const dynamic = 'force-static';
export const dynamicParams = false;

const SIZE = { width: 1200, height: 630 };

/** One social image per page that is shared: the home in each language, every article and every case study (`caso-<slug>`), at /og/<locale>/<name>.png. */
export function generateStaticParams() {
    return routing.locales.flatMap(locale => [
        { locale, file: 'home.png' },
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

const logo = async () => {
    const svg = await readFile(path.join(process.cwd(), 'public', 'logotipo.svg'), 'utf8');
    return `data:image/svg+xml;base64,${Buffer.from(svg.replaceAll('fill="#232323"', 'fill="#f2eee6"')).toString('base64')}`;
};

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; file: string }> }) {
    const { locale, file } = await params;
    const name = file.replace(/\.png$/, '');
    let kicker: string;
    let title: string;
    let footer: string;

    if (name === 'home') {
        const t = await getTranslations({ locale, namespace: 'Portfolio' });
        kicker = locale === 'es' ? 'Estudio independiente de producto digital' : 'Independent digital product studio';
        title = t('intro.title').replace(/\s*\n\s*/g, ' ');
        footer = locale === 'es' ? 'MVPs · SaaS · Herramientas web · AI-first' : 'MVPs · SaaS · Web tools · AI-first';
    } else if (name === 'articulos') {
        const articles = getArticleSlugs(locale);
        if (articles.length === 0) return new Response('Not found', { status: 404 });
        kicker = 'Basezero';
        title = locale === 'es' ? 'Artículos' : 'Articles';
        footer = `${authorName} · ${locale === 'es' ? `${articles.length} artículos` : `${articles.length} articles`}`;
    } else if (name.startsWith('caso-')) {
        const study = getCaseStudy(locale, name.slice('caso-'.length));
        if (!study) return new Response('Not found', { status: 404 });
        kicker = `${locale === 'es' ? 'Caso de estudio' : 'Case study'} · ${study.name}`;
        const headline = study.title.replace(/^[^:]+:\s*/, '');
        title = headline.charAt(0).toUpperCase() + headline.slice(1);
        footer = `${study.facets.join(' · ')} · ${study.year}`;
    } else {
        const article = getArticle(locale, name);
        if (!article) return new Response('Not found', { status: 404 });
        kicker = `${article.category} · ${locale === 'es' ? 'Artículo' : 'Article'}`;
        title = article.title;
        footer = `${authorName} · ${locale === 'es' ? `${article.readingMinutes} min de lectura` : `${article.readingMinutes} min read`}`;
    }

    const [logoSrc, fontList] = await Promise.all([logo(), fonts()]);
    return new ImageResponse(
        (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', padding: '72px 80px', background: '#232323', color: '#f2eee6', fontFamily: 'Schibsted Grotesk' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by ImageResponse, not the page */}
                    <img src={logoSrc} width={230} height={41} alt="Basezero" />
                    <div style={{ fontSize: 24, color: '#9a9a94', letterSpacing: 2, textTransform: 'uppercase' }}>{kicker}</div>
                </div>
                <div style={{ display: 'flex', fontSize: title.length > 40 ? 76 : 92, fontWeight: 700, lineHeight: 1.02, letterSpacing: -3, maxWidth: 1000 }}>{title}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #33332f', paddingTop: 28, fontSize: 26, color: '#b8b8b2' }}>
                    <div style={{ display: 'flex' }}>{footer}</div>
                    <div style={{ display: 'flex', color: '#f2eee6' }}>basezero.dev</div>
                </div>
            </div>
        ),
        { ...SIZE, fonts: fontList },
    );
}
