import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const services = [
  {
    slug: 'consultoria-digital',
    name: 'Consultoria digital',
    summary: 'Uma conversa de 1 hora para destravar a presença online do seu negócio.',
    description:
      'Analisamos seu site, suas redes e seus concorrentes antes da reunião. Você sai com uma lista curta de prioridades e sabe por onde começar.',
    priceCents: 19000,
    deliveryDays: 3,
    includes: ['Diagnóstico prévio', 'Reunião online de 1 hora', 'Plano de ação em PDF'],
  },
  {
    slug: 'identidade-visual',
    name: 'Identidade visual',
    summary: 'Logo, cores e tipografia para sua marca ser reconhecida.',
    description:
      'Criamos uma identidade simples e consistente a partir do que sua marca quer transmitir, pronta para usar em redes sociais, site e impressos.',
    priceCents: 69000,
    deliveryDays: 10,
    includes: ['Logo em 3 versões', 'Paleta de cores e tipografia', 'Guia rápido de uso', '2 rodadas de ajustes'],
  },
  {
    slug: 'landing-page',
    name: 'Landing page',
    summary: 'Uma página rápida e responsiva, feita para gerar contatos.',
    description:
      'Desenvolvemos uma página única com foco em uma ação: receber contatos. Inclui textos, formulário e publicação no seu domínio.',
    priceCents: 129000,
    deliveryDays: 15,
    includes: ['Design responsivo', 'Textos da página', 'Formulário de contato', 'Publicação no seu domínio'],
  },
];

for (const { includes, ...data } of services) {
  const service = { ...data, includes: includes.join('\n') };
  await prisma.service.upsert({ where: { slug: service.slug }, update: service, create: service });
}

console.log(`${services.length} serviços cadastrados.`);
await prisma.$disconnect();
